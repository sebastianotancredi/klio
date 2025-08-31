// carousel.js

// Elenco di librerie e relativi endpoint arXiv-like o simili
const libraryEndpoints = [
  {
    name: 'arXiv',
    url: 'https://export.arxiv.org/api/query?search_query=' +
         'cat:chem-ph+OR+cat:physics.chem-ph+OR+cat:q-bio+' +
         'OR+cat:chem-org+OR+cat:chem-synth+OR+cat:chem-analyt+OR+cat:chem-inorg+OR+cat:nano&' +
         'max_results=40&sortBy=submittedDate&sortOrder=descending'
  },
  {
    name: 'bioRxiv',
    url: 'https://api.biorxiv.org/details/biorxiv/2025-01-01/2025-12-31?subject=chemistry'
  },
  {
    name: 'chemRxiv',
    url: 'https://chemrxiv.org/api/v1/publications?subject=chemistry&limit=40'
  },
  {
    name: 'PubMedCentral',
    url: 'https://www.ncbi.nlm.nih.gov/pmc/utils/oa/oa.fcgi?format=json&subject=chemistry&count=40'
  }
];

/**
 * Verifica se un paper è stato pubblicato negli ultimi 30 giorni
 */
function isWithinLast30Days(dateStr) {
  const published = new Date(dateStr);
  const now = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(now.getDate() - 30);
  return published >= thirtyDaysAgo;
}

/**
 * Calcola un punteggio di "autorevolezza" basato su vari fattori
 */
function calculateAuthorityScore(paper) {
  let score = 0;


  // Numero di autori
  const authorCount = paper.authors.split(',').length;
  score += Math.min(authorCount * 0.5, 3);

  // Lunghezza del titolo
  const titleLength = paper.title.length;
  score += titleLength > 80 ? 2 : (titleLength > 50 ? 1 : 0);

  // Lunghezza dell'abstract
  const abstractLength = paper.abstract ? paper.abstract.length : 0;
  score += abstractLength > 500 ? 2 : (abstractLength > 200 ? 1 : 0);

  // Recency
  const daysOld = Math.floor((new Date() - new Date(paper.published)) / (1000 * 60 * 60 * 24));
  score += daysOld < 7 ? 2 : (daysOld < 15 ? 1 : 0);

  // Random
  score += Math.random() * 1.5;

  return parseFloat(score.toFixed(2));
}

/**
 * Estrae e normalizza i paper da un feed arXiv-like XML o JSON
 */
async function fetchFromLibrary(endpoint) {
  try {
    const res = await fetch(endpoint.url);
    if (!res.ok) throw new Error(`Errore chiamata ${endpoint.name}`);
    const text = await res.text();

    // Se XML (arXiv)...
    if (endpoint.name === 'arXiv') {
      const parser = new DOMParser();
      const xml = parser.parseFromString(text, 'application/xml');
      return Array.from(xml.querySelectorAll('entry')).map(entry => ({
        title: entry.querySelector('title')?.textContent.trim() || '',
        authors: Array.from(entry.querySelectorAll('author > name'))
                       .map(n => n.textContent.trim()).join(', '),
        link: entry.querySelector('link[title="pdf"]')?.href
              || entry.querySelector('id')?.textContent || '',
        published: entry.querySelector('published')?.textContent.split('T')[0] || '',
        abstract: entry.querySelector('summary')?.textContent.trim() || '',
        source: 'arXiv'
      }));
    }

    // Se JSON (bioRxiv)
    if (endpoint.name === 'bioRxiv') {
      const json = JSON.parse(text);
      return (json.collection || []).map(item => ({
        title: item.title,
        authors: item.authors,
        link: item.doi_url,
        published: item.date,
        abstract: item.abstract,
        source: 'bioRxiv'
      }));
    }

    // chemRxiv API JSON
    if (endpoint.name === 'chemRxiv') {
      const json = JSON.parse(text);
      return (json.data || []).map(item => ({
        title: item.title,
        authors: item.authors.join(', '),
        link: item.doi,
        published: item.date,
        abstract: item.abstract,
        source: 'chemRxiv'
      }));
    }

    // PubMed Central XML via JSON wrapper
    if (endpoint.name === 'PubMedCentral') {
      const json = JSON.parse(text);
      return (json.records || []).map(item => ({
        title: item.title,
        authors: item.authors ? item.authors.join(', ') : '',
        link: item.link,
        published: item.date,
        abstract: item.abstract || '',
        source: 'PubMedCentral'
      }));
    }

    return [];
  } catch (e) {
    console.error(e);
    return [];
  }
}

/**
 * Recupera e combina i paper da tutte le librerie, applica filtri
 */
async function fetchAllPapers() {
  const all = [];
  for (const lib of libraryEndpoints) {
    const papers = await fetchFromLibrary(lib);
    all.push(...papers);
  }

  // Solo ultimi 30 giorni e con titolo/autori
  const recent = all.filter(p => isWithinLast30Days(p.published) && p.title && p.authors);

  // Calcola authorityScore
  recent.forEach(p => p.authorityScore = calculateAuthorityScore(p));
  

  // Ordina e prendi top 12
  return recent
    .sort((a, b) => b.authorityScore - a.authorityScore)
    .slice(0, 12);
}

/**
 * Dati di fallback
 */
function getFallbackPapers() {
  return [
    { title: 'Quantum Materials Design', authors: 'A. Rossi', published: new Date().toISOString().split('T')[0], link: '#', abstract: '', source: 'Fallback', authorityScore:4.5 },
    { title: 'Synthesis of Organometallics', authors: 'Bianchi L.', published: new Date().toISOString().split('T')[0], link: '#', abstract: '', source: 'Fallback', authorityScore:4.0 }
  ];
}

/**
 * Popola il carosello con i paper selezionati
 */
async function populateCarousel() {
  const wrapper = document.getElementById('papers-wrapper');
  if (!wrapper) return;
  wrapper.innerHTML = '<div class="swiper-slide loading">Caricamento paper...</div>';

  let papers;
  try {
    papers = await fetchAllPapers();
    if (papers.length === 0) throw new Error('Nessun paper');
  } catch {
    papers = getFallbackPapers();
  }

  wrapper.innerHTML = '';
  papers.forEach(p => {
    const slide = document.createElement('div');
    slide.className = 'swiper-slide';
    slide.innerHTML = `
      <div class="paper-title">${p.title}</div>
      <div class="paper-meta">
        <strong>Autori:</strong> ${p.authors}<br>
        <strong>Pubblicato:</strong> ${p.published}<br>
        <strong>Quality:</strong> ⭐${p.authorityScore}/5<br>
        <strong>Fonte:</strong> ${p.source}
      </div>
      <a class="paper-link" href="${p.link}" target="_blank" rel="noopener">📄 PDF</a>
    `;
    wrapper.appendChild(slide);
  });

  new Swiper('.swiper-container', {
    slidesPerView: 3,
    spaceBetween: 20,
    loop: papers.length >= 3,
    autoplay: { delay: 5000, disableOnInteraction: false },
    navigation: { nextEl: '.swiper-button-next', prevEl: '.swiper-button-prev' },
    pagination: { el: '.swiper-pagination', clickable: true, dynamicBullets: true },
    breakpoints: {
      320: { slidesPerView:1, spaceBetween:10 },
      768: { slidesPerView:2, spaceBetween:15 },
      1024:{ slidesPerView:3, spaceBetween:20 }
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', populateCarousel);
} else {
  populateCarousel();
}

// Debug
window.debugCarousel = { fetchAllPapers, populateCarousel, isWithinLast30Days };
