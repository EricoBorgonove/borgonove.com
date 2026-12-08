// Route metadata shared by the app (runtime <head> updates) and by
// scripts/generate-seo.mjs (static HTML per route, sitemap.xml, robots.txt).
// Keep this file free of JSX and browser APIs so Node can import it.


export const SITE_URL = "https://borgonove.tech";
export const SITE_NAME = "Borgonove Tech";
export const DEFAULT_IMAGE = "/og-image.jpg";

const SUBJECT_PATHS = {
  afd: "/disciplinas/afd",
  algoritmos: "/disciplinas/algoritmos",
  "analise-dados": "/disciplinas/analise-dados",
  "arquitetura-software": "/disciplinas/arquitetura-software",
  "arquitetura-software-techplay": "/disciplinas/arquitetura-software-techplay",
  docker: "/disciplinas/docker",
  esbmc: "/disciplinas/esbmc",
  "git-github": "/disciplinas/git-github",
  "modelagem-banco-dados": "/disciplinas/modelagem-dados",
  "protocolo-http": "/disciplinas/protocolo-http",
  postgresql: "/disciplinas/postgresql",
  python: "/disciplinas/python",
  "python-pandas": "/disciplinas/python-pandas",
  "tailwind-css": "/disciplinas/tailwind-css",
};

const ROADMAP_PATHS = {
  ciberseguranca: "/roadmaps/ciberseguranca",
  "git-github": "/roadmaps/git-github",
  javascript: "/roadmaps/javascript",
  "logica-programacao": "/roadmaps/logica-programacao",
  php: "/roadmaps/php",
  "python-pandas": "/roadmaps/python-pandas",
};

// [pt title, pt description, en title, en description]
const EXTRA_PAGES = {
  "/blog": [
    "Blog",
    "Artigos sobre desenvolvimento web, dados, bancos de dados e carreira em tecnologia.",
    "Blog",
    "Articles about web development, data, databases and technology careers.",
  ],
  "/aviso-de-privacidade": [
    "Aviso de Privacidade",
    "Como o Borgonove Tech coleta, usa e protege dados pessoais, cookies e preferências.",
    "Privacy Notice",
    "How Borgonove Tech collects, uses and protects personal data, cookies and preferences.",
  ],
  "/laboratorio-ui": [
    "Laboratório de UI",
    "Exemplos interativos de componentes e padrões de interface usados no site.",
    "UI Lab",
    "Interactive examples of the interface components and patterns used on the site.",
  ],
  "/disciplinas/algoritmos/linguagem-natural": [
    "Algoritmos em Linguagem Natural",
    "Exercícios de algoritmos descritos em linguagem natural, passo a passo, para treinar lógica de programação.",
    "Algorithms in Natural Language",
    "Algorithm exercises described step by step in natural language to practice programming logic.",
  ],
  "/disciplinas/algoritmos/programacao-discursiva": [
    "Algoritmos: Questões Discursivas",
    "Banco com 600 questões discursivas de programação para estudar e revisar algoritmos.",
    "Algorithms: Open-Ended Questions",
    "A bank of 600 open-ended programming questions to study and review algorithms.",
  ],
  "/disciplinas/esbmc/instalacao": [
    "ESBMC: Instalação",
    "Guia de instalação do ESBMC, verificador de modelos para programas C e C++.",
    "ESBMC: Installation",
    "Installation guide for ESBMC, the bounded model checker for C and C++ programs.",
  ],
  "/disciplinas/esbmc/tabelas-comandos": [
    "ESBMC: Tabelas de Comandos",
    "Referência rápida dos comandos e opções do ESBMC.",
    "ESBMC: Command Tables",
    "Quick reference for ESBMC commands and options.",
  ],
  "/disciplinas/postgresql/bancos-temporais": [
    "Bancos de Dados Temporais no PostgreSQL",
    "Ranges, validade, histórico, auditoria e modelos bitemporais no PostgreSQL com exemplos práticos.",
    "Temporal Databases in PostgreSQL",
    "Ranges, validity periods, history, auditing and bitemporal models in PostgreSQL with practical examples.",
  ],
  "/disciplinas/postgresql/exercicios": [
    "PostgreSQL: Exercícios",
    "Listas de exercícios de SQL no PostgreSQL: criação de tabelas, consultas, joins, agregações e transações.",
    "PostgreSQL: Exercises",
    "PostgreSQL SQL exercise lists: table creation, queries, joins, aggregations and transactions.",
  ],
  "/disciplinas/postgresql/material-apoio": [
    "PostgreSQL: Material de Apoio",
    "Tabelas de referência do PostgreSQL: tipos de dados, restrições e modificadores de colunas.",
    "PostgreSQL: Reference Material",
    "PostgreSQL reference tables: data types, constraints and column modifiers.",
  ],
  "/disciplinas/python/estacionamento": [
    "Python: Projeto Estacionamento",
    "Projeto prático em Python para controlar entrada, saída e cobrança de um estacionamento.",
    "Python: Parking Lot Project",
    "A hands-on Python project to manage parking lot entries, exits and billing.",
  ],
  "/disciplinas/python-pandas/listas-exercicios": [
    "Pandas: Listas de Exercícios",
    "Exercícios práticos de análise de dados com Python e Pandas.",
    "Pandas: Exercise Lists",
    "Hands-on data analysis exercises with Python and Pandas.",
  ],
  "/disciplinas/python-pandas/prova": [
    "Pandas: Prova",
    "Avaliação prática de Python e Pandas para revisar os conteúdos da disciplina.",
    "Pandas: Exam",
    "A practical Python and Pandas assessment to review the course content.",
  ],
  "/disciplinas/python-pandas/exercicios-base": [
    "Pandas: Exercícios Base",
    "Exercícios introdutórios de Pandas: leitura, seleção, filtros e agregações.",
    "Pandas: Core Exercises",
    "Introductory Pandas exercises: reading, selecting, filtering and aggregating.",
  ],
  "/disciplinas/python-pandas/exercicios": [
    "Pandas: Exercícios",
    "Exercícios de análise de dados com Pandas, do básico ao intermediário.",
    "Pandas: Exercises",
    "Data analysis exercises with Pandas, from beginner to intermediate.",
  ],
  "/disciplinas/python-pandas/matplotlib": [
    "Matplotlib: Guia Rápido",
    "Comandos essenciais do Matplotlib para criar e personalizar gráficos em Python.",
    "Matplotlib: Cheat Sheet",
    "Essential Matplotlib commands to create and customize charts in Python.",
  ],
  "/disciplinas/python-pandas/seaborn": [
    "Seaborn: Guia Rápido",
    "Comandos essenciais do Seaborn para visualização estatística de dados em Python.",
    "Seaborn: Cheat Sheet",
    "Essential Seaborn commands for statistical data visualization in Python.",
  ],
  "/disciplinas/python-pandas/csv-excel": [
    "Pandas: CSV e Excel",
    "Como ler, tratar e exportar arquivos CSV e Excel com Pandas.",
    "Pandas: CSV and Excel",
    "How to read, clean and export CSV and Excel files with Pandas.",
  ],
  "/disciplinas/python-pandas/tabelas": [
    "Pandas: Tabelas de Referência",
    "Referência rápida dos métodos mais usados do Pandas, organizados por tarefa.",
    "Pandas: Reference Tables",
    "Quick reference for the most used Pandas methods, organized by task.",
  ],
  "/disciplinas/tailwind-css/tabelas": [
    "Tailwind CSS: Tabelas de Classes",
    "Referência de classes do Tailwind CSS: layout, flexbox, grid, espaçamento, cores e tipografia.",
    "Tailwind CSS: Class Tables",
    "Tailwind CSS class reference: layout, flexbox, grid, spacing, colors and typography.",
  ],
};

// Paths served by another canonical URL.
const ALIASES = {
  "/disciplinas/postgresql/tabelas": "/disciplinas/postgresql/material-apoio",
};

// Parametrized routes: when a page has not set its own metadata yet, the
// closest parent page's metadata is used.
const DYNAMIC_PREFIXES = [
  "/blog/",
  "/laboratorio-ui/",
  "/disciplinas/analise-dados/",
  "/disciplinas/arquitetura-software/",
  "/disciplinas/arquitetura-software-techplay/",
  "/disciplinas/postgresql/exercicios/",
  "/disciplinas/postgresql/material-apoio/",
  "/disciplinas/postgresql/",
  "/disciplinas/python-pandas/listas-exercicios/",
];

const NOINDEX_PREFIXES = ["/admin"];

// Indexable, but not listed in sitemap.xml: blog posts have their own
// sitemap (/sitemap-blog.xml, built from the database by the server).
// Listing /blog in sitemap.xml and robots.txt is left to a separate change.
const OUTSIDE_SITEMAP_PREFIXES = ["/blog"];

const NOT_FOUND = {
  pt: { title: "Página não encontrada", description: "A página que você procura não existe ou foi movida." },
  en: { title: "Page not found", description: "The page you are looking for does not exist or has moved." },
};

function entry(ptTitle, ptDescription, enTitle, enDescription) {
  return {
    pt: { title: ptTitle, description: ptDescription },
    en: { title: enTitle ?? ptTitle, description: enDescription ?? ptDescription },
  };
}

function fromLocale(pt, en) {
  return entry(pt?.title, pt?.description, en?.title, en?.description);
}

export function createRouteMeta(ptLocale, enLocale) {
  const pages = {};

  pages["/"] = {
    pt: {
      title: `${SITE_NAME} | Desenvolvimento web, dados e ensino de tecnologia`,
      fullTitle: true,
      description: ptLocale.home.hero.description,
    },
    en: {
      title: `${SITE_NAME} | Web development, data and technology teaching`,
      fullTitle: true,
      description: enLocale.home.hero.description,
    },
  };
  pages["/disciplinas"] = fromLocale(ptLocale.subjects, enLocale.subjects);
  pages["/roadmaps"] = fromLocale(ptLocale.roadmaps, enLocale.roadmaps);
  pages["/utilidades"] = entry(
    ptLocale.utilities.title,
    "Ferramentas online gratuitas: geradores, validadores, sorteios, timers e calculadoras.",
    enLocale.utilities.title,
    "Free online tools: generators, validators, draws, timers and calculators.",
  );
  pages["/contato"] = fromLocale(ptLocale.contactPage, enLocale.contactPage);

  for (const [key, path] of Object.entries(SUBJECT_PATHS)) {
    pages[path] = fromLocale(ptLocale.subjects.items[key], enLocale.subjects.items[key]);
  }
  for (const [key, path] of Object.entries(ROADMAP_PATHS)) {
    const pt = ptLocale.roadmaps.items[key];
    const en = enLocale.roadmaps.items[key];
    pages[path] = entry(`Roadmap ${pt.title}`, pt.description, `${en.title} Roadmap`, en.description);
  }
  for (const [categoryKey, category] of Object.entries(ptLocale.utilities.categories)) {
    for (const [key, item] of Object.entries(category.items ?? {})) {
      pages[`/utilidades/${key}`] = fromLocale(item, enLocale.utilities.categories[categoryKey]?.items?.[key]);
    }
  }
  for (const [path, values] of Object.entries(EXTRA_PAGES)) {
    pages[path] = entry(...values);
  }

  return pages;
}

function normalizePath(pathname) {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

export function resolveRouteMeta(pages, pathname, language = "pt") {
  const lang = language.startsWith("en") ? "en" : "pt";
  const path = normalizePath(pathname);
  const noindex = NOINDEX_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  const alias = Object.keys(ALIASES).find((from) => path === from || path.startsWith(`${from}/`));
  const canonicalPath = alias ? ALIASES[alias] + path.slice(alias.length) : path;

  if (pages[canonicalPath]) {
    return { ...pages[canonicalPath][lang], canonicalPath, noindex };
  }

  const prefix = DYNAMIC_PREFIXES.find((candidate) => canonicalPath.startsWith(candidate));
  if (prefix) {
    const parent = normalizePath(prefix);
    if (pages[parent]) {
      return { ...pages[parent][lang], canonicalPath, noindex };
    }
  }

  if (noindex) {
    return { title: "Admin", description: "", canonicalPath: path, noindex: true };
  }

  return { ...NOT_FOUND[lang], canonicalPath: null, noindex: true };
}

export function formatTitle(meta) {
  if (!meta?.title) return SITE_NAME;
  return meta.fullTitle ? meta.title : `${meta.title} | ${SITE_NAME}`;
}

export function absoluteUrl(path) {
  return `${SITE_URL}${path === "/" ? "/" : path}`;
}

function matchesPrefix(path, prefixes) {
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export function listIndexablePaths(pages) {
  return Object.keys(pages).filter((path) => !matchesPrefix(path, NOINDEX_PREFIXES));
}

export function listSitemapPaths(pages) {
  return listIndexablePaths(pages).filter((path) => !matchesPrefix(path, OUTSIDE_SITEMAP_PREFIXES));
}
