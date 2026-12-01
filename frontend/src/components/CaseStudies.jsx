import React, { useState, useEffect, useRef, useCallback } from 'react';

const CASE_STUDIES = [
  {
    id: 'singapore',
    city: 'Singapore',
    icon: 'river',
    color: '#3669A9', // ocean deep
    colorLight: '#E6EEF7',
    programme: 'ABC Waters Programme',
    project: 'Bishan-Ang Mo Kio Park Restoration',
    tags: ['Stormwater Management', 'River Restoration', 'Urban Park'],
    heroStats: [
      { value: '48%', label: 'Flood-prone area reduced' },
      { value: '22–63%', label: 'Peak runoff reduction' },
      { value: '30 min', label: 'Peak discharge delay' },
      { value: '60+', label: 'Projects completed' },
    ],
    challenge: {
      title: 'The Challenge',
      text: 'Before: The Kallang River was confined to a 2.7 km concrete canal that ran to the southern edges of the park. The river was heavily used as a concrete drainage channel, separating two residential areas and prone to flooding during storms. The area was unsafe for public access.',
    },
    solution: {
      title: 'The Solution & Transformation',
      text: 'After: The concrete canal was converted into a naturalized 3.2 km meandering river with gentle slopes, wetland cells, and riparian vegetation. The adjacent parkland now doubles as a conveyance channel during high water events. The project was completed in 2012 and covers 62 hectares.',
    },
    keyData: [
      { label: 'Project duration', value: 'Design (2007–2010) + Construction (2009–2012)' },
      { label: 'Total cost', value: 'SGD 76 million (approx. $57 million USD)' },
      { label: 'River length transformed', value: '3.2 km (from 2.7 km concrete channel)' },
      { label: 'Park area', value: '62 hectares' },
      { label: 'Annual visitors', value: 'Over 3 million' },
      { label: 'Designer', value: 'Atelier Dreiseitl (Herbert Dreiseitl, lead designer)' },
    ],
    outcomeColumns: ['Metric', 'Target / Design', 'Verified Result'],
    outcomes: [
      { col1: 'Flood-prone urban area reduction', col2: 'Reduce flood risk', col3: '48% (56→29 ha, 2010–2019)' },
      { col1: 'Peak runoff reduction', col2: '22–63% by feature type', col3: 'Measured: 22–63%' },
      { col1: 'Peak discharge delay', col2: 'Design target', col3: 'Measured: 30 minutes' },
      { col1: 'Biodiversity', col2: 'Ecological restoration', col3: 'Native species return, otter population established' },
      { col1: 'ABC Waters projects', col2: 'Multiple projects', col3: '60+ completed within 10+ years' },
    ],
    sources: [
      { text: 'National Library Board Singapore (2023): Bishan-Ang Mo Kio Park official documentation' },
      { text: "Herbert Dreiseitl (2022): 'Blue-Green-Sponges in Urbanization' — Living Architecture Monitor" },
      { text: 'Urban Nature Atlas (2021): Case study documentation on Kallang River restoration' },
      { text: 'Henning Larsen Architects: Project documentation — Bishan-Ang Mo Kio Park and Kallang River' },
      { text: "Singapore's National University (2020): 'From Trash to Treasure: Kallang River Restoration'" },
    ],
    sourceLink: 'https://una.city/nbs/singapore/bishan-ang-mo-kio-park-kallang-river-restoration',
    beforeAfter: {
      beforeSrc: '/images/Singapore_before_canal.png',
      afterSrc: '/images/Singapore_after.png',
      beforeAlt: 'Singapore Kallang River concrete canal before restoration',
      afterAlt: 'Singapore Bishan-Ang Mo Kio Park naturalized river after restoration',
      beforeLabel: 'Concrete Canal (Before)',
      afterLabel: 'Naturalized River (After)',
      beforeCaption: 'The 2.7 km concrete drainage channel — fenced off, separating neighborhoods, and prone to flash flooding.',
      afterCaption: 'The 3.2 km naturalized meandering river — integrated floodplains, lush parklands, and 3M+ annual visitors.'
    }
  },
  {
    id: 'copenhagen',
    city: 'Copenhagen',
    icon: 'rain',
    color: '#347745', // turf green
    colorLight: '#E8F1E1',
    programme: 'Cloudburst Management Plan',
    project: 'Tåsinge Plads & Climate Quarter Østerbro',
    tags: ['Extreme Events', 'Blue-Green Spaces', 'Cloudburst Resilience'],
    heroStats: [
      { value: '€800M', label: '2011 cloudburst damage' },
      { value: '€1.5B', label: 'Total plan investment' },
      { value: '€200M+', label: 'Savings vs pipe approach' },
      { value: '300', label: 'Projects over 20 years' },
    ],
    challenge: {
      title: 'The Challenge',
      text: "Before: Tåsinge Plads was a plain grass area and parking space (described as 'the dullest place on earth' by residents). The 2011 cloudburst caused €800 million in damage, with hospital flooding and 90,644 insurance claims. Traditional grey infrastructure could not handle extreme rainfall.",
    },
    solution: {
      title: 'The Solution & Transformation',
      text: 'After: Tåsinge Plads was transformed into a green oasis with sunken plaza design. The plaza collects and stores 1.8 million litres of stormwater from 10,500 m² (rooftops + roads). During dry periods, it functions as a recreational space with flowerbeds, seating, and community gathering areas. Designed by GHB Landscape Architects & City of Copenhagen.',
    },
    keyData: [
      { label: '2011 cloudburst damage', value: '€800 million (6 billion Danish kroner)' },
      { label: 'Insurance claims', value: '90,644' },
      { label: 'Rainfall event', value: '150 mm in less than 2 hours (1-in-1,000-year event)' },
      { label: 'Tåsinge Plads area serviced', value: '10,500 m² (7,500 m² roads + 3,000 m² rooftops)' },
      { label: 'Storage capacity', value: '1.8 million litres' },
      { label: 'Plan timeframe', value: '20 years (2012–2032), 300 projects across 8 catchment areas' },
      { label: 'Full cost of Cloudburst Plan', value: '€1.5 billion' },
    ],
    outcomeColumns: ['Metric', 'Value', 'Status'],
    outcomes: [
      { col1: 'Cost-benefit vs. grey infrastructure', col2: '€200+ million savings', col3: 'Verified (cost analysis, 2012)' },
      { col1: 'Stormwater detention capacity', col2: '1.8 million litres (Tåsinge alone)', col3: 'Operational (completed 2014)' },
      { col1: 'Flood damage reduction', col2: '70%+ for extreme events', col3: 'Modeled (100-year projection)' },
      { col1: 'Urban space quality', col2: '3 major plazas transformed', col3: 'Completed (2014–2017)' },
      { col1: 'Community space usage', col2: 'Cafes, recreation, gatherings', col3: 'Active (documented 2023)' },
    ],
    sources: [
      { text: 'City of Copenhagen (2012): Cloudburst Management Plan official documentation' },
      { text: "Weave News (2023): 'How Copenhagen's Most Devastating Rain Storm Inspired Climate Adaptation'" },
      { text: "Living Architecture Monitor (2023): 'Østerbro Klimakvarter — First Climate Adaptation Neighborhood'" },
      { text: "Centre for Liveable Cities Singapore (2019): 'Cloudburst Solutions in Copenhagen' — comparative study" },
      { text: "State of Green (2023): 'Copenhagen's First Climate Resilient Neighbourhood'" },
      { text: 'EU Climate Adaptation Platform: Case study documentation on Tåsinge Plads' },
    ],
    sourceLink: 'https://dac.dk/en/magazine/places/tasinge-plads-a-pioneering-project-for-the-climate-14',
    beforeAfter: {
      beforeSrc: '/images/CopenhagenImage1.webp',
      afterSrc: '/images/CopenhagenImage2.webp',
      beforeAlt: 'Copenhagen Tåsinge Plads sunken plaza stormwater retention',
      afterAlt: 'Copenhagen Climate Quarter Østerbro blue-green street redesign',
      beforeLabel: 'Tåsinge Plads (Plaza)',
      afterLabel: 'Climate Quarter (Neighbourhood)',
      beforeCaption: 'Tåsinge Plads sunken plaza — captures and stores 1.8M litres of extreme cloudburst rainwater beneath urban play features.',
      afterCaption: 'Climate Quarter Østerbro — Copenhagen’s first climate-resilient neighbourhood with bioswales & green streets.'
    }
  },
  {
    id: 'rotterdam',
    city: 'Rotterdam',
    icon: 'waves',
    color: '#6E6455', // earth
    colorLight: '#F1EEE8',
    programme: 'Room for the River',
    project: 'Nijmegen Waal River Widening',
    tags: ['River Widening', 'Dike Relocation', 'Secondary Channel'],
    heroStats: [
      { value: '€2.3B', label: 'Total investment' },
      { value: '30+', label: 'Locations on 4 rivers' },
      { value: '16,000 m³/s', label: 'Discharge capacity' },
      { value: '2023', label: 'Saved from worst flooding' },
    ],
    challenge: {
      title: 'The Challenge',
      text: 'Before: Nijmegen sat at a bottleneck on the River Waal with constricted channel creating high flood risk. In 1993 and 1995, floods nearly breached dikes, forcing 200,000–250,000 evacuations. Climate projections (2000) showed future rainfall would exceed dike capacity. The city needed fundamental redesign.',
    },
    solution: {
      title: 'The Solution & Transformation',
      text: "After: Dike relocated 350 metres inland + excavated secondary channel (4 km long, 150–200 m wide). This widened the floodplain and created new urban island for recreation. Project completed 2015. Doubled the river's discharge capacity at that location, turning a danger into urban waterfront opportunity.",
    },
    keyData: [
      { label: 'Dike relocation', value: '350 metres inland from original position' },
      { label: 'Secondary channel length', value: '4 km' },
      { label: 'Secondary channel width', value: '150–200 metres' },
      { label: 'Excavated material', value: 'Nearly 5 million cubic metres of sand' },
      { label: 'Project cost', value: '€351 million (I-Lent consortium phase)' },
      { label: 'Total programme investment', value: '€2.3 billion (30+ locations, 4 rivers)' },
      { label: 'Construction dates', value: '2012–2015 (Nijmegen phase)' },
      { label: 'Designers', value: 'Royal Haskoning, I-Lent Consortium, City of Nijmegen' },
    ],
    outcomeColumns: ['Metric', 'Target', 'Verified Result'],
    outcomes: [
      { col1: 'Discharge capacity increase', col2: '16,000 m³/sec (1:1,250 year flood)', col3: 'Doubled at Nijmegen bottleneck' },
      { col1: 'River rise reduction', col2: 'Reduce flood levels upstream', col3: 'Measured: Significant reduction' },
      { col1: 'Urban development', col2: 'New island + parks + housing', col3: 'Completed: River park operational' },
      { col1: 'New bridges', col2: '3 bridges connecting Lent–Nijmegen', col3: 'Operational' },
      { col1: '2023 extreme rainfall event', col2: 'Test of system', col3: 'Saved country from worst flooding' },
      { col1: 'Program adoption', col2: '30+ locations nationwide', col3: 'Expanded beyond 2015; ongoing' },
    ],
    sources: [
      { text: "Dutch Water Sector (2015): 'Room for the River programme officially commissioned at Nijmegen'" },
      { text: "Scientific American (2024): 'How the Dutch Make Room for the River'" },
      { text: "Environment & Society Portal (2021): 'Metamorphosis of a Waterway: The City of Nijmegen'" },
      { text: 'Royal Haskoning: Project documentation — Room for the River Nijmegen' },
      { text: 'Rijkswaterstaat (Netherlands): Room for the River official programme documentation' },
      { text: 'Resilient Watersheds Toolbox: Natural Water Retention Measures case study' },
      { text: "PRX World (2016): 'Why Holland is Making Room for Water' — multimedia documentation" },
    ],
    sourceLink: 'https://www.dutchwatersector.com/news/biggest-icon-project-of-room-for-the-river-programme-officially-commissioned-at-nijmegen-the',
    beforeAfter: {
      beforeSrc: '/images/RotterdamImages1.jpg',
      afterSrc: '/images/RotterdamImages2.jpg',
      beforeAlt: 'Rotterdam Nijmegen dike relocation and secondary channel excavation',
      afterAlt: 'Rotterdam Room for the River transformed island park at Lent',
      beforeLabel: 'Excavation & Dike Relocation (Before)',
      afterLabel: 'Room for the River (After)',
      beforeCaption: 'Dike relocated 350m inland and massive 4 km secondary channel excavation to relieve the bottleneck.',
      afterCaption: 'Transformed waterfront, recreational river park at Lent, and doubled river discharge capacity (16,000 m³/s).'
    }
  },
];

/* ---------- Scroll reveal wrapper ---------- */
// Simple line icons (replace emoji so they match the illustrated style of the site)
const ICON_PATHS = {
  river: ['M3 7c2.5-2 5.5-2 8 0s5.5 2 8 0', 'M3 12c2.5-2 5.5-2 8 0s5.5 2 8 0', 'M3 17c2.5-2 5.5-2 8 0s5.5 2 8 0'],
  rain: ['M17.5 15a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.3 1.8A3.6 3.6 0 0 0 7 15', 'M8 18l-1 2', 'M12 18l-1 2', 'M16 18l-1 2'],
  waves: ['M2 14c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2', 'M2 19c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2', 'M12 4v6', 'M9 7l3 3 3-3'],
  alert: ['M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01'],
  check: ['M22 11.1V12a10 10 0 1 1-5.9-9.1', 'M22 4 12 14l-3-3'],
  compare: ['M12 3v18', 'M8 8l-4 4 4 4', 'M16 8l4 4-4 4'],
  chart: ['M3 3v18h18', 'M7 15l4-4 3 3 5-6'],
  book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z', 'M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5'],
  pin: ['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z', 'M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
};

const LineIcon = ({ name, size = 20, color = 'currentColor', className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {(ICON_PATHS[name] || []).map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
);

const Reveal = ({ children, delay = 0, className = '' }) => {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect(); // animate once
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -60px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out motion-reduce:transition-none ${
        visible
          ? 'opacity-100 translate-y-0'
          : 'opacity-0 translate-y-8 motion-reduce:opacity-100 motion-reduce:translate-y-0'
      } ${className}`}
    >
      {children}
    </div>
  );
};

const CaseStudyBeforeAfterSlider = ({ beforeAfter, cityColor }) => {
  const [position, setPosition] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef(null);

  // Reset to 50% whenever active case study changes
  useEffect(() => {
    setPosition(50);
  }, [beforeAfter?.beforeSrc, beforeAfter?.afterSrc]);

  const updatePosition = useCallback((clientX) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const pct = Math.min(100, Math.max(0, (x / rect.width) * 100));
    setPosition(pct);
  }, []);

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updatePosition(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    updatePosition(e.clientX);
  };

  const handlePointerUp = (e) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setIsDragging(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      setPosition(prev => Math.max(0, prev - 5));
    } else if (e.key === 'ArrowRight') {
      setPosition(prev => Math.min(100, prev + 5));
    } else if (e.key === 'Home') {
      setPosition(0);
    } else if (e.key === 'End') {
      setPosition(100);
    }
  };

  const showBeforeBadge = position > 8;
  const showAfterBadge = position < 92;

  return (
    <div className="bg-white border border-[#C8D7BC]/80 rounded-2xl p-5 md:p-7 flex flex-col gap-4 text-left shadow-sm">
      {/* Section Title & Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#C8D7BC]/40 pb-3.5">
        <div>
          <h3 className="text-base md:text-[17px] font-bold text-[#1F2A24] m-0 flex items-center gap-2">
            <LineIcon name="compare" size={18} color={cityColor} />
            <span>Visual Transformation: Before &amp; After</span>
          </h3>
          <p className="text-xs text-[#6E6455] m-0 mt-0.5">
            Drag the vertical divider left or right to compare the before and after states
          </p>
        </div>

        {/* Quick Position Presets */}
        <div className="flex items-center gap-1.5 self-start sm:self-auto bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setPosition(100)}
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-all duration-150 cursor-pointer ${position >= 98 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
          >
            Before
          </button>
          <button
            type="button"
            onClick={() => setPosition(50)}
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-all duration-150 cursor-pointer ${Math.abs(position - 50) < 3 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
          >
            50 / 50
          </button>
          <button
            type="button"
            onClick={() => setPosition(0)}
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-all duration-150 cursor-pointer ${position <= 2 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
          >
            After
          </button>
        </div>
      </div>

      {/* Main Image Slider Container */}
      <div
        ref={containerRef}
        tabIndex={0}
        role="slider"
        aria-label="Before and after comparison slider"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative w-full aspect-[16/10] sm:aspect-[16/9] lg:aspect-[21/9] max-h-[640px] rounded-xl sm:rounded-2xl overflow-hidden cursor-ew-resize select-none bg-slate-900 border border-slate-200 shadow-md touch-none focus:outline-hidden focus:ring-2 focus:ring-[#3669A9]/50"
      >
        {/* AFTER Image (Full Background) */}
        <img
          src={beforeAfter.afterSrc}
          alt={beforeAfter.afterAlt}
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover block pointer-events-none"
        />

        {/* BEFORE Image (Clipped overlay) */}
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={beforeAfter.beforeSrc}
            alt={beforeAfter.beforeAlt}
            draggable={false}
            className="w-full h-full object-cover block"
          />
        </div>

        {/* Floating BEFORE Badge */}
        <div
          className="absolute top-3.5 left-3.5 flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-[#6E6455]/90 text-white backdrop-blur-md shadow-md border border-white/20 pointer-events-none transition-opacity duration-200 z-10"
          style={{ opacity: showBeforeBadge ? 1 : 0 }}
        >
          <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
          <span>BEFORE</span>
        </div>

        {/* Floating AFTER Badge */}
        <div
          className="absolute top-3.5 right-3.5 flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-[#347745]/90 text-white backdrop-blur-md shadow-md border border-white/20 pointer-events-none transition-opacity duration-200 z-10"
          style={{ opacity: showAfterBadge ? 1 : 0 }}
        >
          <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
          <span>AFTER</span>
        </div>

        {/* Vertical Divider Stick */}
        <div
          className="absolute top-0 bottom-0 pointer-events-none z-20"
          style={{
            left: `${position}%`,
            transform: 'translateX(-50%)',
            width: '3px',
            background: 'white',
            boxShadow: '0 0 14px rgba(0,0,0,0.6)',
          }}
        />

        {/* Central Drag Handle Button */}
        <div
          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white shadow-xl flex items-center justify-center border-2 border-white transition-transform duration-100 ${isDragging ? 'scale-110 shadow-2xl ring-4' : 'hover:scale-105'}`}
          style={{
            left: `${position}%`,
            cursor: isDragging ? 'grabbing' : 'ew-resize',
            ringColor: cityColor || '#3669A9',
          }}
        >
          <div className="flex items-center gap-1 text-slate-700 font-bold text-xs">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6"/>
            </svg>
            <div className="w-[1.5px] h-3.5 bg-slate-300 rounded-full" />
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 18 6-6-6-6"/>
            </svg>
          </div>
        </div>

        {/* Drag Interaction Prompt */}
        {!isDragging && position === 50 && (
          <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md text-white text-[11px] font-medium px-3.5 py-1 rounded-full pointer-events-none shadow-sm flex items-center gap-1.5 animate-pulse z-10">
            <span>⟵ Drag to compare ⟶</span>
          </div>
        )}
      </div>

      {/* Before / After Captions Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div
          className={`p-3.5 rounded-xl border transition-all duration-200 ${position > 40 ? 'bg-amber-50/70 border-amber-200/80 shadow-xs' : 'bg-slate-50 border-slate-200 opacity-60'}`}
        >
          <div className="text-[11.5px] font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1 mb-1">
            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            <span>{beforeAfter.beforeLabel || 'Before State'}</span>
          </div>
          <p className="text-xs sm:text-[13px] text-slate-700 m-0 leading-relaxed">
            {beforeAfter.beforeCaption}
          </p>
        </div>

        <div
          className={`p-3.5 rounded-xl border transition-all duration-200 ${position < 60 ? 'bg-emerald-50/70 border-emerald-200/80 shadow-xs' : 'bg-slate-50 border-slate-200 opacity-60'}`}
        >
          <div className="text-[11.5px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1 mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{beforeAfter.afterLabel || 'Transformed State'}</span>
          </div>
          <p className="text-xs sm:text-[13px] text-slate-700 m-0 leading-relaxed">
            {beforeAfter.afterCaption}
          </p>
        </div>
      </div>
    </div>
  );
};

/* ---------- Scroll progress bar ---------- */
const ScrollProgress = ({ color }) => {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      setPct(h > 0 ? (window.scrollY / h) * 100 : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <div className="fixed top-0 left-0 right-0 h-1 z-50 pointer-events-none">
      <div
        className="h-full transition-[width] duration-100 ease-out"
        style={{ width: `${pct}%`, background: color, boxShadow: `0 0 10px ${color}` }}
      />
    </div>
  );
};

/* ---------- Count-up numbers ---------- */
const formatCount = (value, p) =>
  value.replace(/\d[\d,]*\.?\d*/g, (m) => {
    const n = parseFloat(m.replace(/,/g, ''));
    const d = (m.split('.')[1] || '').length;
    const v = (n * p).toFixed(d);
    return m.includes(',')
      ? Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
      : v;
  });

const CountUp = ({ value, duration = 1400 }) => {
  const skip = /^\d{4}$/.test(value.trim()); // years like 2023 stay static
  const ref = useRef(null);
  const [text, setText] = useState(skip ? value : formatCount(value, 0));

  useEffect(() => {
    if (skip) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setText(value);
      return;
    }
    let raf;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setText(t < 1 ? formatCount(value, eased) : value);
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    if (ref.current) io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, duration, skip]);

  return <span ref={ref} className="tabular-nums">{text}</span>;
};

const CaseStudies = ({ highlightedCaseTitle, clearHighlight }) => {
  const [activeId, setActiveId] = useState('singapore');

  useEffect(() => {
    if (highlightedCaseTitle) {
      const matched = CASE_STUDIES.find(cs =>
        cs.city.toLowerCase() === highlightedCaseTitle.toLowerCase() ||
        highlightedCaseTitle.toLowerCase().includes(cs.id) ||
        cs.programme.toLowerCase().includes(highlightedCaseTitle.toLowerCase())
      );
      if (matched) {
        setActiveId(matched.id);
        setTimeout(() => {
          document.getElementById('cs-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 200);
      }
      if (clearHighlight) clearHighlight();
    }
  }, [highlightedCaseTitle, clearHighlight]);

  const active = CASE_STUDIES.find(cs => cs.id === activeId);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-6 flex flex-col gap-8 animate-[fadeInUp_0.4s_ease_both]" id="cs-top">
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-10px) rotate(4deg); }
        }
        @keyframes drift {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(24px, -16px) scale(1.12); }
        }
        @keyframes shimmer {
          from { transform: translateX(-120%) skewX(-12deg); }
          to { transform: translateX(450%) skewX(-12deg); }
        }
      `}</style>

      <ScrollProgress color={active?.color || '#3669A9'} />

      {/* Page Header */}
      <div className="border-b-1.5 border-[#A99E8A]/40 pb-5 text-left">
        <h2 className="text-[22px] sm:text-[26px] font-extrabold text-[#1F2A24] m-0 mb-1.5 tracking-tight">Global Case Studies</h2>
        <p className="text-sm sm:text-[15px] text-[#6E6455] m-0 leading-relaxed">
          Three cities. Three flood crises solved. One proven strategy: Blue-Green-Grey infrastructure.
        </p>
      </div>

      {/* City Tab Switcher */}
      <div
        className="relative grid w-full sm:w-fit p-1.5 rounded-full bg-[#E5ECE0]/90 backdrop-blur-md border border-[#C8D7BC] shadow-[inset_0_1.5px_3px_rgba(31,42,36,0.07),0_2px_8px_rgba(31,42,36,0.03)]"
        style={{ gridTemplateColumns: `repeat(${CASE_STUDIES.length}, 1fr)` }}
        role="tablist"
      >
        {/* Sliding liquid glass pill */}
        <div
          aria-hidden
          className="absolute top-1.5 bottom-1.5 left-1.5 rounded-full bg-gradient-to-b from-white/70 via-white/35 to-white/15 backdrop-blur-xl border border-white/60 border-t-white/95 overflow-hidden transition-transform duration-500 ease-[cubic-bezier(.34,1.45,.5,1)] motion-reduce:transition-none"
          style={{
            width: `calc((100% - 0.75rem) / ${CASE_STUDIES.length})`,
            transform: `translateX(${CASE_STUDIES.findIndex(c => c.id === activeId) * 100}%)`,
            boxShadow: `inset 0 1.5px 2px rgba(255,255,255,0.95), inset 0 -1.5px 2px rgba(31,42,36,0.05), 0 6px 20px -2px rgba(31,42,36,0.12), 0 0 20px ${CASE_STUDIES.find(c => c.id === activeId)?.color}38`,
          }}
        >
          {/* Specular liquid sheen highlight */}
          <div className="absolute inset-x-2.5 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/80 to-transparent pointer-events-none" />
          {/* Subtle bottom chromatic caustics reflection */}
          <div
            className="absolute inset-x-3 bottom-0 h-[28%] rounded-full pointer-events-none blur-[1px]"
            style={{
              background: `radial-gradient(ellipse at bottom, ${CASE_STUDIES.find(c => c.id === activeId)?.color}44 0%, transparent 70%)`
            }}
          />
        </div>

        {CASE_STUDIES.map(cs => {
          const isSelected = activeId === cs.id;
          return (
            <button
              key={cs.id}
              role="tab"
              aria-selected={isSelected}
              className={`relative z-10 min-w-0 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2.5 sm:px-5 py-2 sm:py-2.5 bg-transparent border-0 rounded-full text-xs sm:text-sm lg:text-[15px] font-semibold transition-all duration-300 cursor-pointer ${
                isSelected
                  ? 'text-[#1F2A24] font-bold drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)]'
                  : 'text-[#6E6455] hover:text-[#1F2A24]'
              }`}
              onClick={() => setActiveId(cs.id)}
            >
              <span
                className={`leading-none transition-all duration-300 ${
                  isSelected ? 'scale-110' : 'opacity-60 hover:opacity-85'
                }`}
              >
                <LineIcon name={cs.icon} size={18} color={isSelected ? cs.color : '#6E6455'} />
              </span>
              <span className="max-w-full truncate">{cs.city}</span>
            </button>
          );
        })}
      </div>

      {/* Active Case Study Document */}
      {active && (
        <div className="flex flex-col gap-7" key={active.id}>

          {/* Document Hero */}
          <Reveal>
            <div className="relative overflow-hidden isolate border-l-5 rounded-2xl p-5 sm:p-8 flex flex-col gap-5 text-left" style={{ borderLeftColor: active.color, background: active.colorLight }}>
              {/* Drifting orbs */}
              <div
                aria-hidden
                className="absolute -top-16 -right-10 w-64 h-64 rounded-full blur-3xl opacity-40 -z-10 animate-[drift_9s_ease-in-out_infinite] motion-reduce:animate-none"
                style={{ background: active.color }}
              />
              <div
                aria-hidden
                className="absolute -bottom-20 left-1/3 w-56 h-56 rounded-full blur-3xl opacity-25 -z-10 animate-[drift_12s_ease-in-out_infinite_reverse] motion-reduce:animate-none"
                style={{ background: active.color }}
              />

              <div className="flex items-center gap-3 sm:gap-5 md:flex-row flex-col text-left md:items-center items-start">
                <span
                  className="shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/80 border flex items-center justify-center shadow-sm animate-[float_4s_ease-in-out_infinite] motion-reduce:animate-none"
                  style={{ borderColor: active.color + '40' }}
                >
                  <LineIcon name={active.icon} size={30} color={active.color} />
                </span>
                <div>
                  <div className="text-[13px] font-bold tracking-wider uppercase mb-1" style={{ color: active.color }}>{active.programme}</div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F2A24] m-0 mb-1.5 tracking-tight">{active.city}: {active.programme}</h2>
                  <div className="text-sm text-[#6E6455] font-medium flex items-center gap-1.5">
                    <LineIcon name="pin" size={14} />
                    {active.project}
                  </div>
                </div>
              </div>

              <div className="flex gap-2 flex-wrap">
                {active.tags.map((tag, i) => (
                  <span key={i} className="px-3 py-1 rounded-[20px] text-[12.5px] font-semibold" style={{ background: active.color + '18', color: active.color }}>
                    {tag}
                  </span>
                ))}
              </div>

              {/* Hero Stats Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-black/7 pt-5">
                {active.heroStats.map((s, i) => (
                  <Reveal key={i} delay={i * 100}>
                    <div className="flex flex-col gap-1 text-left">
                      <div className="text-xl sm:text-[26px] font-extrabold leading-tight" style={{ color: active.color }}><CountUp value={s.value} /></div>
                      <div className="text-xs text-[#6E6455] font-medium leading-normal">{s.label}</div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </Reveal>

          {/* Challenge + Solution */}
          <Reveal>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white border border-[#C8D7BC]/80 rounded-2xl p-6 sm:p-7 flex flex-col gap-2.5 text-left shadow-sm border-t-4 border-t-[#F2C230] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl">
                <span className="w-10 h-10 rounded-xl bg-[#F2C230]/20 flex items-center justify-center text-[#6E6455]">
                  <LineIcon name="alert" size={20} />
                </span>
                <h3 className="text-base font-bold text-[#1F2A24] m-0">{active.challenge.title}</h3>
                <p className="text-[14.5px] text-[#1F2A24] leading-relaxed m-0">{active.challenge.text}</p>
              </div>
              <div className="bg-white border border-[#C8D7BC]/80 rounded-2xl p-6 sm:p-7 flex flex-col gap-2.5 text-left shadow-sm border-t-4 border-t-[#347745] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl">
                <span className="w-10 h-10 rounded-xl bg-[#347745]/12 flex items-center justify-center text-[#347745]">
                  <LineIcon name="check" size={20} />
                </span>
                <h3 className="text-base font-bold text-[#1F2A24] m-0">{active.solution.title}</h3>
                <p className="text-[14.5px] text-[#1F2A24] leading-relaxed m-0">{active.solution.text}</p>
              </div>
            </div>
          </Reveal>

          {/* Before / After Interactive Comparison Slider */}
          {active.beforeAfter && (
            <Reveal>
              <CaseStudyBeforeAfterSlider
                beforeAfter={active.beforeAfter}
                cityColor={active.color}
              />
            </Reveal>
          )}

          {/* Key Project Data */}
          <Reveal>
            <div className="bg-white border border-[#C8D7BC]/80 rounded-2xl p-6 sm:p-7 md:px-8 text-left shadow-sm">
              <h3 className="text-base md:text-[17px] font-bold text-[#1F2A24] m-0 mb-4">🏗️ Key Project Data</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {active.keyData.map((item, i) => (
                  <Reveal key={i} delay={i * 70} className="h-full">
                    <div
                      className="h-full bg-[#C8D7BC]/15 border border-[#C8D7BC]/60 rounded-xl p-4 flex flex-col gap-1 text-left transition-all duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-md hover:border-[var(--c)]"
                      style={{ '--c': active.color }}
                    >
                      <div className="text-[11.5px] font-bold text-[#6E6455] uppercase tracking-wider">{item.label}</div>
                      <div className="text-sm font-semibold text-[#1F2A24] leading-snug">{item.value}</div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </Reveal>

          {/* Measured Outcomes Table */}
          <Reveal>
            <div className="bg-white border border-[#C8D7BC]/80 rounded-2xl p-5 sm:p-7 md:px-8 text-left shadow-sm">
              <h3 className="text-base md:text-[17px] font-bold text-[#1F2A24] m-0 mb-4 flex items-center gap-2">
                <LineIcon name="chart" size={18} color={active.color} />
                Measured Outcomes
              </h3>
              <div className="overflow-x-auto rounded-xl border border-[#C8D7BC]/70">
                <table className="w-full border-collapse text-sm">
                  <thead className="bg-[#C8D7BC]/25 border-b border-[#A99E8A]/30">
                    <tr>
                      {active.outcomeColumns.map((col, i) => (
                        <th key={i} className="px-4 py-3 text-left text-[12.5px] font-bold text-[#1F2A24] uppercase tracking-wider" style={i === 2 ? { color: active.color } : {}}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {active.outcomes.map((row, i) => (
                      <tr key={i} className="border-b border-[#C8D7BC]/20 hover:bg-[#C8D7BC]/10 last:border-none">
                        <td className="px-4 py-3.5 text-[#1F2A24] leading-relaxed text-left"><strong>{row.col1}</strong></td>
                        <td className="px-4 py-3.5 text-[#1F2A24] leading-relaxed text-left">{row.col2}</td>
                        <td className="px-4 py-3.5 leading-relaxed text-left font-bold" style={{ color: active.color }}>{row.col3}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Reveal>

          {/* Sources & References */}
          <Reveal>
            <div className="bg-white border border-[#C8D7BC]/80 rounded-2xl p-5 sm:p-7 md:px-8 flex flex-col gap-4 text-left shadow-sm">
              <h3 className="text-base md:text-[17px] font-bold text-[#1F2A24] m-0 mb-4 flex items-center gap-2">
                <LineIcon name="book" size={18} color={active.color} />
                Sources &amp; References
              </h3>
              <ul className="list-none p-0 m-0 flex flex-col gap-2 text-left">
                {active.sources.map((src, i) => (
                  <li key={i} className="text-[13.5px] text-[#1F2A24] leading-relaxed p-2.5 bg-[#C8D7BC]/10 rounded-lg border-l-3 border-[#347745]">{src.text}</li>
                ))}
              </ul>
              <a
                href={active.sourceLink}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative overflow-hidden inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-white text-[13.5px] font-bold bg-[#3669A9] hover:bg-[#347745] transition-colors self-start no-underline shadow-sm"
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 w-1/4 bg-white/30 -translate-x-[120%] group-hover:animate-[shimmer_0.9s_ease]"
                />
                <span className="relative">View Primary Source →</span>
              </a>
            </div>
          </Reveal>

        </div>
      )}
    </div>
  );
};

export default CaseStudies;