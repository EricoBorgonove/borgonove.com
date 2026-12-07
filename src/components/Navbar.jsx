import { useContentTranslation } from "../hooks/useContentTranslation";
import { Button, Input, Panel, Select } from "./ui/Patterns";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import logo from "../assets/images/logo.webp";
import logoB9 from "../assets/images/logob9.webp";
import { useAdminAuth } from "../hooks/useAdminAuth";
import { ADMIN_ENABLED, BLOG_ENABLED } from "../config/features";

const sectionItems = [
  { href: "/roadmaps", label: "Roadmaps" },
];

function normalizeText(value) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function slugify(value) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

let searchDataPromise;

// Search-only data is large, so it is fetched the first time the search opens.
function loadSearchData() {
  if (!searchDataPromise) {
    searchDataPromise = Promise.all([
      import("../data/algoritmos-listas.json"),
      import("../data/postgresqlExercises"),
      import("../data/postgresqlTables"),
      import("../data/postgresqlTopics"),
    ])
      .then(([algoritmos, exercises, tables, topics]) => ({
        algoritmosListas: algoritmos.default,
        getPostgresqlExerciseQuestion: exercises.getPostgresqlExerciseQuestion,
        postgresqlExerciseLists: exercises.postgresqlExerciseLists,
        postgresqlTables: tables.postgresqlTables,
        postgresqlTopics: topics.postgresqlTopics,
      }))
      .catch((error) => {
        searchDataPromise = undefined;
        throw error;
      });
  }
  return searchDataPromise;
}

function getInitialTheme() {
  if (typeof window === "undefined") {
    return "dark";
  }
  const savedTheme = window.localStorage.getItem("site-theme");
  if (savedTheme === "light" || savedTheme === "dark") {
    return savedTheme;
  }
  return "dark";
}

function ThemeToggle({ theme, onToggle, labels, className = "" }) {
  const { text: uiText } = useContentTranslation();

  const isDark = theme === "dark";

  return (
    <Button variant="custom"
      type="button"
      onClick={onToggle}
      className={`relative inline-flex h-9 w-[78px] items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
        isDark ? "bg-black border-black" : "bg-orange-500 border-orange-500"
      } ${className}`}
      aria-label={uiText(isDark ? labels.toLight : labels.toDark)}
      title={uiText(isDark ? labels.light : labels.dark)}
    >
      <span
        className={`absolute text-white transition-all duration-300 ${
          isDark ? "left-3" : "right-3"
        }`}
      >
        {isDark ? (
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
            <path
              fill="currentColor"
              d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
            <path
              fill="currentColor"
              d="M12 5a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1Zm0 11a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0v-1a1 1 0 0 1 1-1ZM6 11a1 1 0 1 1 0 2H5a1 1 0 1 1 0-2h1Zm13 0a1 1 0 1 1 0 2h-1a1 1 0 1 1 0-2h1ZM7.05 7.05a1 1 0 0 1 1.41 0l.71.7a1 1 0 0 1-1.41 1.42l-.71-.71a1 1 0 0 1 0-1.41Zm7.78 7.78a1 1 0 0 1 1.41 0l.71.71a1 1 0 0 1-1.41 1.41l-.71-.7a1 1 0 0 1 0-1.42ZM7.76 14.83a1 1 0 0 1 1.41 1.41l-.7.71a1 1 0 0 1-1.42-1.41l.71-.71Zm8.48-8.48a1 1 0 0 1 1.41 1.41l-.7.71a1 1 0 1 1-1.42-1.41l.71-.71ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z"
            />
          </svg>
        )}
      </span>
      <span
        className={`absolute h-7 w-7 rounded-full bg-white shadow-[0_3px_12px_rgba(0,0,0,0.35)] transition-all duration-300 ${
          isDark ? "right-1" : "left-1"
        }`}
        aria-hidden="true"
      />
      <span className="sr-only">{uiText(isDark ? labels.darkActive : labels.lightActive)}</span>
    </Button>
  );
}

function LanguageToggle({ currentLanguage, onChange, label }) {
  const { text: uiText } = useContentTranslation();

  return (
    <label className="inline-flex items-center gap-2">
      <span className="sr-only">{uiText(label)}</span>
      <Select
        aria-label={uiText(label)}
        value={currentLanguage}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 bg-slate-900/70 border border-slate-700 rounded-xl px-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
      >
        <option value="pt">{uiText("PT")}</option>
        <option value="en">{uiText("EN")}</option>
      </Select>
    </label>
  );
}

export default function Navbar() {
  const { text: uiText } = useContentTranslation();

  const { t, i18n } = useTranslation();
  const { isAuthenticated } = useAdminAuth();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchData, setSearchData] = useState(null);
  const [theme, setTheme] = useState(getInitialTheme);
  const searchContainerRef = useRef(null);
  const mobileSearchContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const currentLanguage =
    (i18n.resolvedLanguage || i18n.language || "pt").startsWith("en") ? "en" : "pt";
  const isEn = currentLanguage === "en";

  useEffect(() => {
    if (!searchOpen || searchData) {
      return undefined;
    }
    let active = true;
    loadSearchData()
      .then((data) => {
        if (active) setSearchData(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [searchOpen, searchData]);

  const searchItems = useMemo(() => {
    const pageLabel = isEn ? "Page" : "Página";
    const subjectLabel = isEn ? "Subject" : "Disciplina";

    const baseSearchItems = [
      {
        title: isEn ? "Home" : "Início",
        subtitle: "Home",
        path: "/#inicio",
        keywords: "home inicio inico principal",
      },
      {
        title: t("roadmaps.title"),
        subtitle: pageLabel,
        path: "/roadmaps",
        keywords: "roadmaps trilhas tracks learning aprendizado estudos",
      },
      {
        title: t("roadmapPages.ciber.title"),
        subtitle: t("roadmaps.title"),
        path: "/roadmaps/ciberseguranca",
        keywords: "ciberseguranca cybersecurity cyber security blue team red team soc pentest appsec cloud security",
      },
      {
        title: t("roadmapPages.javascript.title"),
        subtitle: t("roadmaps.title"),
        path: "/roadmaps/javascript",
        keywords: "javascript js ecmascript dom async await node api front-end back-end",
      },
      {
        title: t("roadmapPages.logic.title"),
        subtitle: t("roadmaps.title"),
        path: "/roadmaps/logica-programacao",
        keywords: "logica lógica programming logic algoritmos pseudocodigo estruturas repeticao condicional funcoes",
      },
      {
        title: isEn ? "Privacy Notice" : "Aviso de Privacidade",
        subtitle: pageLabel,
        path: "/aviso-de-privacidade",
        keywords: "privacidade privacy lgpd cookies dados data",
      },
      BLOG_ENABLED && {
        title: t("navbar.blog"),
        subtitle: pageLabel,
        path: "/blog",
        keywords: "blog artigos articles novidades",
      },
      {
        title: t("navbar.utilities"),
        subtitle: pageLabel,
        path: "/utilidades",
        keywords: "utilities utilidades ferramentas tools",
      },
      {
        title: isEn ? "ZIP Code Finder" : "Buscador de CEP",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/busca-cep",
        keywords: "cep zipcode zip code endereco address viacep busca finder",
      },
      {
        title: isEn ? "BMI Calculator" : "Calculadora de IMC",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/imc",
        keywords: "imc bmi massa corporal body mass",
      },
      {
        title: isEn ? "Exam Timer" : "Timer de Prova",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/timer-prova",
        keywords: "timer tempo prova exam countdown cronometro relógio",
      },
      {
        title: isEn ? "Number Draw" : "Sorteio de Números",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/sorteio-numeros",
        keywords: "draw sorteio numeros numbers random aleatorio",
      },
      {
        title: isEn ? "Instagram Draw" : "Sorteio Instagram",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/sorteio-instagram",
        keywords: "instagram comentario comment draw sorteio",
      },
      {
        title: isEn ? "Password Generator" : "Gerador de Senhas",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/gerador-senhas",
        keywords: "senha password generator segura forte",
      },
      {
        title: isEn ? "CPF/CNPJ Validator" : "Validador CPF/CNPJ",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/validador-cpf-cnpj",
        keywords: "cpf cnpj validate validator documento document",
      },
      {
        title: isEn ? "Date/Time Converter" : "Conversor de Datas/Horas",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/conversor-data-hora",
        keywords: "data date hora time converter timezone fuso utc",
      },
      {
        title: isEn ? "Interest Calculator" : "Calculadora de Juros",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/calculadora-juros",
        keywords: "juros interest simples compostos compound",
      },
      {
        title: isEn ? "QR Code Generator" : "Gerador de QR Code",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/gerador-qrcode",
        keywords: "qrcode qr code generator gerar",
      },
      {
        title: isEn ? "Team Draw" : "Sorteio de Times",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/sorteio-times",
        keywords: "times teams draw groups grupos",
      },
      {
        title: isEn ? "Pomodoro Timer" : "Cronômetro Pomodoro",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/pomodoro",
        keywords: "pomodoro focus foco pausa break timer",
      },
      {
        title: isEn ? "SQL/JSON Mock Generator" : "Gerador SQL/JSON Mock",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/mock-sql-json",
        keywords: "sql json mock test data dados",
      },
      {
        title: isEn ? "Text Comparator" : "Comparador de Textos",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/comparador-textos",
        keywords: "comparador comparator textos text diff linhas lines",
      },
      {
        title: isEn ? "Regex Tester" : "Corretor de Regex",
        subtitle: t("navbar.utilities"),
        path: "/utilidades/testador-regex",
        keywords: "regex regular expression expressoes regulares",
      },
      {
        title: t("navbar.subjects"),
        subtitle: pageLabel,
        path: "/disciplinas",
        keywords: "disciplinas subjects ensino educacao education",
      },
      {
        title: t("subjects.items.algoritmos.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/algoritmos",
        keywords: "algoritmos algorithms listas exercicios exercises logic logica",
      },
      {
        title: t("subjects.items.analise-dados.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/analise-dados",
        keywords:
          "analise de dados análise de dados data analysis pandas estatistica estatística correlacao correlação outliers dashboard graficos gráficos",
      },
      {
        title: isEn ? "Students and Grades Dataset" : "Dataset de alunos e notas",
        subtitle: t("subjects.items.analise-dados.title"),
        path: "/disciplinas/analise-dados/lista-exercicios-90-questoes",
        keywords:
          "lista exercicios analise dados 90 questoes pandas estatistica correlacao visualizacao dataset alunos notas",
      },
      {
        title: isEn ? "Credit Analysis Dataset" : "Dataset para análise de crédito",
        subtitle: t("subjects.items.analise-dados.title"),
        path: "/disciplinas/analise-dados/dataset-analise-credito",
        keywords:
          "analise de credito análise de crédito credit analysis dataset score risco inadimplencia inadimplência clientes pandas estatistica",
      },
      {
        title: t("subjects.items.arquitetura-software.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/arquitetura-software",
        keywords:
          "arquitetura software architecture ppt aulas base fundamentos escalabilidade latencia requisitos nao funcionais hibridas",
      },
      {
        title: t("subjects.items.arquitetura-software-techplay.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/arquitetura-software-techplay",
        keywords:
          "arquitetura software architecture techplay microservices monolito monolith camadas layers ddd clean hexagonal cap c4 eventos",
      },
      {
        title: t("subjects.items.modelagem-banco-dados.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/modelagem-dados",
        keywords: "modelagem modelagem dados data modeling der entidade relacionamento",
      },
      {
        title: t("subjects.items.git-github.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/git-github",
        keywords: "git github commit branch push pull clone merge",
      },
      {
        title: t("subjects.items.protocolo-http.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/protocolo-http",
        keywords: "http protocolo protocol rest api status code codes 200 404 500 verbs get post put patch delete",
      },
      {
        title: t("subjects.items.postgresql.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/postgresql",
        keywords:
          "postgres postgresql banco dados database sql ddl dml dql select insert update delete joins indices transacoes backup psql",
      },
      {
        title: t("subjects.items.python.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/python",
        keywords:
          "python programação programacao lógica logica poo oop classes objetos funções funcoes terminal exercícios exercicios",
      },
      {
        title: isEn ? "Parking System" : "Sistema de Estacionamento",
        subtitle: t("subjects.items.python.title"),
        path: "/disciplinas/python/estacionamento",
        keywords:
          "python estacionamento parking poo oop classe objeto veiculo veículo placa entrada saida saída datetime ceil dicionario menu terminal",
      },
      {
        title: isEn ? "PostgreSQL Support Material" : "PostgreSQL: Material de apoio",
        subtitle: t("subjects.items.postgresql.title"),
        path: "/disciplinas/postgresql/material-apoio",
        keywords:
          "postgres postgresql material apoio tipos dados restricoes modificadores create table primary key foreign key not null unique default check",
      },
      {
        title: isEn ? "Temporal Databases" : "Bancos Temporais",
        subtitle: t("subjects.items.postgresql.title"),
        path: "/disciplinas/postgresql/bancos-temporais",
        keywords:
          "postgres postgresql bancos temporais temporal database daterange range ranges valid_at tempo validade sistema bitemporal auditoria snapshots histórico historico without overlaps period",
      },
      {
        title: isEn ? "PostgreSQL Exercises" : "PostgreSQL: Exercícios",
        subtitle: t("subjects.items.postgresql.title"),
        path: "/disciplinas/postgresql/exercicios",
        keywords:
          "postgres postgresql exercicios exercícios pratica sql create table select join group by transacoes permissoes backup",
      },
      {
        title: isEn ? "Pandas exercise lists" : "Listas de exercícios de Pandas",
        subtitle: t("subjects.items.python-pandas.title"),
        path: "/disciplinas/python-pandas/listas-exercicios",
        keywords:
          "pandas exercicios exercises listas series dataframe csv excel datasets alunos vendas analytics",
      },
      {
        title: isEn ? "Health dataset exercises" : "Exercícios dataset saúde",
        subtitle: t("subjects.items.python-pandas.title"),
        path: "/disciplinas/python-pandas/listas-exercicios/saude-atendimentos",
        keywords: "pandas saude saúde atendimentos hospitalares excel pacientes hospital limpeza dados",
      },
      {
        title: isEn ? "E-commerce dataset exercises" : "Exercícios dataset e-commerce",
        subtitle: t("subjects.items.python-pandas.title"),
        path: "/disciplinas/python-pandas/listas-exercicios/ecommerce-pedidos",
        keywords: "pandas ecommerce e-commerce pedidos clientes csv vendas ticket entrega pagamento",
      },
      {
        title: isEn ? "Online education dataset exercises" : "Exercícios dataset educação online",
        subtitle: t("subjects.items.python-pandas.title"),
        path: "/disciplinas/python-pandas/listas-exercicios/educacao-online",
        keywords: "pandas educacao educação online ead json alunos cursos notas evasao engajamento",
      },
      {
        title: t("subjects.items.tailwind-css.title"),
        subtitle: subjectLabel,
        path: "/disciplinas/tailwind-css",
        keywords:
          "tailwind css react vite utility classes flex grid spacing typography docs documentation cola cheat sheet",
      },
      {
        title: isEn ? "Tailwind CSS Tables" : "Tailwind CSS: Tabelas",
        subtitle: t("subjects.items.tailwind-css.title"),
        path: "/disciplinas/tailwind-css/tabelas",
        keywords:
          "tailwind css tabelas classes layout flexbox grid spacing colors typography borders shadow responsive transitions transforms",
      },
      {
        title: t("navbar.contact"),
        subtitle: pageLabel,
        path: "/contato",
        keywords: "contato contact fale conosco talk email telefone phone",
      },
      ADMIN_ENABLED && {
        title: t("navbar.adminArea"),
        subtitle: pageLabel,
        path: "/admin",
        keywords: "admin administrativa dashboard painel login restrito protected",
      },
    ].filter(Boolean);

    if (!searchData) {
      return baseSearchItems;
    }

    const {
      algoritmosListas,
      getPostgresqlExerciseQuestion,
      postgresqlExerciseLists,
      postgresqlTables,
      postgresqlTopics,
    } = searchData;

    const listaItems = algoritmosListas.map((lista) => ({
      title: isEn ? lista.titulo_en || lista.titulo : lista.titulo,
      subtitle: `${t("navbar.subjects")} • ${isEn ? lista.tipo_en || lista.tipo : lista.tipo}`,
      path: `/disciplinas/algoritmos#${slugify(isEn ? lista.titulo_en || lista.titulo : lista.titulo)}`,
      keywords: `${lista.titulo} ${lista.tipo} ${lista.titulo_en || ""} ${lista.tipo_en || ""} algoritmos algorithms exercicios exercises lista list`,
    }));

    const postgresqlItems = postgresqlTopics.map((topic) => ({
      title: topic.title,
      subtitle: `${t("subjects.items.postgresql.title")} • ${topic.category}`,
      path: `/disciplinas/postgresql/${topic.slug}`,
      keywords: `${topic.title} ${topic.summary} ${topic.category} postgresql postgres sql`,
    }));

    const postgresqlTableItems = postgresqlTables.map((table) => ({
      title: table.title,
      subtitle: `${t("subjects.items.postgresql.title")} • ${table.category}`,
      path: `/disciplinas/postgresql/material-apoio/${table.slug}`,
      keywords: `${table.title} ${table.summary} ${table.category} postgresql postgres sql material apoio`,
    }));

    const postgresqlExerciseListItems = postgresqlExerciseLists.map((list) => ({
      title: `Lista ${list.title}`,
      subtitle: `${t("subjects.items.postgresql.title")} • Exercícios`,
      path: `/disciplinas/postgresql/exercicios/${list.slug}`,
      keywords: `${list.title} ${list.summary} ${list.level} postgresql postgres sql exercicios prática`,
    }));

    const postgresqlExerciseItems = postgresqlExerciseLists.flatMap((list) =>
      list.blocks.map((block) => ({
        title: block.title,
        subtitle: `${t("subjects.items.postgresql.title")} • Lista ${list.title}`,
        path: `/disciplinas/postgresql/exercicios/${list.slug}/${block.slug}`,
        keywords: `${list.title} ${block.title} ${block.summary} ${block.level} ${block.exercises.map(getPostgresqlExerciseQuestion).join(" ")} postgresql postgres sql exercicios prática`,
      }))
    );

    return [
      ...baseSearchItems,
      ...listaItems,
      ...postgresqlItems,
      ...postgresqlTableItems,
      ...postgresqlExerciseListItems,
      ...postgresqlExerciseItems,
    ];
  }, [isEn, t, searchData]);

  const searchResults = useMemo(() => {
    const normalizedQuery = normalizeText(query.trim());

    if (!normalizedQuery) {
      return [];
    }

    return searchItems
      .filter((item) =>
        normalizeText(`${item.title} ${item.subtitle} ${item.keywords}`).includes(normalizedQuery)
      )
      .slice(0, 8);
  }, [query, searchItems]);

  function closeSearch() {
    setSearchOpen(false);
    setQuery("");
  }

  function toggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  function handleLanguageChange(nextLanguage) {
    i18n.changeLanguage(nextLanguage);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("site-language", nextLanguage);
    }
  }

  function handleNavigate(path) {
    if (path === `${location.pathname}${location.hash}`) {
      closeSearch();
      setOpen(false);
      return;
    }

    navigate(path);
    closeSearch();
    setOpen(false);
  }

  function handleSearchSubmit(event) {
    event.preventDefault();

    if (searchResults.length === 0) {
      return;
    }

    handleNavigate(searchResults[0].path);
  }

  function handleCloseMobileMenu() {
    setOpen(false);
  }

  useEffect(() => {
    const isLight = theme === "light";
    document.body.classList.toggle("light-theme", isLight);
    document.documentElement.style.colorScheme = isLight ? "light" : "dark";
    window.localStorage.setItem("site-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!searchOpen) {
      return;
    }

    searchInputRef.current?.focus();

    function handleOutsideClick(event) {
      const clickedDesktopSearch =
        searchContainerRef.current && searchContainerRef.current.contains(event.target);
      const clickedMobileSearch =
        mobileSearchContainerRef.current && mobileSearchContainerRef.current.contains(event.target);

      if (!clickedDesktopSearch && !clickedMobileSearch) {
        closeSearch();
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        closeSearch();
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [searchOpen]);

  const themeLabels = {
    toLight: t("navbar.theme.toLight"),
    toDark: t("navbar.theme.toDark"),
    light: t("navbar.theme.light"),
    dark: t("navbar.theme.dark"),
    darkActive: t("navbar.theme.darkActive"),
    lightActive: t("navbar.theme.lightActive"),
  };

  return (
    <header className="fixed top-6 left-1/2 -translate-x-1/2 w-[92%] max-w-6xl z-50">
      <Panel as="div" layout="plain" className="rounded-2xl px-4 sm:px-6 xl:px-7 py-3 xl:py-4 flex items-center justify-between gap-3">
        <Link to="/" className="inline-flex items-center gap-3 min-w-0 shrink-0">
          <img
            src={theme === "light" ? logoB9 : logo}
            alt={uiText("Borgonove Tech")}
            width="745"
            height="112"
            className="h-5 sm:h-6 xl:h-7 w-auto max-w-[140px] sm:max-w-[170px] xl:max-w-[190px] object-contain"
          />
          <span className="sr-only">{uiText("Borgonove.tech")}</span>
        </Link>

        <nav className="hidden xl:flex flex-1 min-w-0 justify-center gap-5 2xl:gap-8 text-sm font-medium">
          <span
            className="text-cyan-300 whitespace-nowrap"
            title={uiText(t("navbar.adminArea"))}
          >
            {uiText(t("navbar.me"))}
          </span>
          {sectionItems.map((item) => (
            <Link key={item.href} to={item.href} className="menu-link whitespace-nowrap">
              {uiText(t("navbar.roadmaps"))}
            </Link>
          ))}
          {BLOG_ENABLED && (
            <Link to="/blog" className="menu-link whitespace-nowrap">
              {uiText(t("navbar.blog"))}
            </Link>
          )}
          <Link to="/utilidades" className="menu-link whitespace-nowrap">
            {uiText(t("navbar.utilities"))}
          </Link>
          <Link to="/disciplinas" className="menu-link whitespace-nowrap">
            {uiText(t("navbar.subjects"))}
          </Link>
        </nav>

        <div ref={searchContainerRef} className="hidden xl:flex shrink-0 items-center gap-2 2xl:gap-3 relative">
          {!searchOpen && (
            <Button variant="custom"
              type="button"
              className="border border-slate-700 text-slate-200 px-3 py-2 rounded-xl hover:border-cyan-400 transition whitespace-nowrap"
              aria-label={uiText(t("navbar.search.open"))}
              onClick={() => setSearchOpen(true)}
            >
              {uiText(t("navbar.search.open"))}
            </Button>
          )}

          {searchOpen && (
            <form onSubmit={handleSearchSubmit} className="relative w-44 2xl:w-52">
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-5 w-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              >
                <path
                  fill="currentColor"
                  d="M10.5 3a7.5 7.5 0 1 1-4.7 13.34l-2.57 2.57a1 1 0 1 1-1.42-1.42l2.57-2.57A7.5 7.5 0 0 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z"
                />
              </svg>
              <Input
                ref={searchInputRef}
                type="search"
                placeholder={uiText(t("navbar.search.placeholder"))}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="w-full bg-slate-900/70 border border-slate-700 rounded-xl pl-11 pr-4 py-2 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
              />

              {query.trim() && (
                <Panel as="div" layout="plain" className="absolute top-full mt-2 left-0 w-full  rounded-xl p-2 z-50">
                  {searchResults.length > 0 ? (
                    <div className="space-y-1">
                      {searchResults.map((item) => (
                        <Button variant="custom"
                          key={`${item.path}-${item.title}`}
                          type="button"
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-800/70 transition"
                          onClick={() => handleNavigate(item.path)}
                        >
                          <p className="text-sm text-slate-100">{uiText(item.title)}</p>
                          <p className="text-xs text-slate-400">{uiText(item.subtitle)}</p>
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <p className="px-3 py-2 text-sm text-slate-400">{uiText(t("navbar.search.none"))}</p>
                  )}
                </Panel>
              )}
            </form>
          )}

          {!searchOpen && (
            <Link
              to="/contato"
              className="bg-cyan-500 hover:bg-cyan-400 text-slate-900 px-4 2xl:px-5 py-2 rounded-xl font-semibold transition whitespace-nowrap"
            >
              {uiText(t("navbar.contact"))}
            </Link>
          )}

          <LanguageToggle
            currentLanguage={currentLanguage}
            onChange={handleLanguageChange}
            label={uiText(t("navbar.language"))}
          />

          {ADMIN_ENABLED && (
          <Link
            to="/admin"
            className={`h-9 min-w-9 rounded-xl border border-slate-700 inline-flex items-center justify-center px-3 transition ${
              isAuthenticated
                ? "bg-cyan-500/15 border-cyan-400 text-cyan-300"
                : "text-slate-300 hover:border-cyan-400 hover:text-cyan-300"
            }`}
            title={uiText(t("navbar.adminArea"))}
            aria-label={uiText(t("navbar.adminArea"))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
              <path
                fill="currentColor"
                d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm0 2.1 6 2.25V11c0 4.1-2.6 8.1-6 9.6-3.4-1.5-6-5.5-6-9.6V6.35L12 4.1ZM9 11a1 1 0 0 1 1-1h4a1 1 0 1 1 0 2h-4a1 1 0 0 1-1-1Z"
              />
            </svg>
          </Link>
          )}

          <ThemeToggle theme={theme} onToggle={toggleTheme} labels={themeLabels} />
        </div>

        <Button variant="custom"
          type="button"
          className="xl:hidden text-2xl shrink-0"
          aria-label={uiText(t("navbar.menuOpen"))}
          onClick={() => setOpen((prev) => !prev)}
        >
          ☰
        </Button>
      </Panel>

      {open && (
        <Panel as="div" layout="plain" className="rounded-2xl mt-3 px-6 py-6 xl:hidden">
          <span className="block py-2 text-cyan-300" title={uiText(t("navbar.adminArea"))}>
            {uiText(t("navbar.me"))}
          </span>
          {sectionItems.map((item) => (
            <Link key={item.href} to={item.href} className="block py-2" onClick={handleCloseMobileMenu}>
              {uiText(t("navbar.roadmaps"))}
            </Link>
          ))}
          {BLOG_ENABLED && (
            <Link to="/blog" className="block py-2" onClick={handleCloseMobileMenu}>
              {uiText(t("navbar.blog"))}
            </Link>
          )}
          <Link to="/utilidades" className="block py-2" onClick={handleCloseMobileMenu}>
            {uiText(t("navbar.utilities"))}
          </Link>
          <Link to="/disciplinas" className="block py-2" onClick={handleCloseMobileMenu}>
            {uiText(t("navbar.subjects"))}
          </Link>
          <Link
            to="/contato"
            onClick={handleCloseMobileMenu}
            className="mt-2 block w-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 px-4 py-2 rounded-xl font-semibold text-center transition"
          >
            {uiText(t("navbar.talkToUs"))}
          </Link>
          {ADMIN_ENABLED && (
          <Link
            to="/admin"
            onClick={handleCloseMobileMenu}
            className={`mt-2 w-full border px-3 py-2 rounded-xl inline-flex items-center justify-center gap-2 transition ${
              isAuthenticated
                ? "border-cyan-400 bg-cyan-500/10 text-cyan-300"
                : "border-slate-700 text-slate-200 hover:border-cyan-400"
            }`}
            title={uiText(t("navbar.adminArea"))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
              <path
                fill="currentColor"
                d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm0 2.1 6 2.25V11c0 4.1-2.6 8.1-6 9.6-3.4-1.5-6-5.5-6-9.6V6.35L12 4.1ZM9 11a1 1 0 0 1 1-1h4a1 1 0 1 1 0 2h-4a1 1 0 0 1-1-1Z"
              />
            </svg>
            <span>{uiText(t("navbar.adminArea"))}</span>
          </Link>
          )}
          <div className="mt-2 flex items-center justify-center gap-2">
            <LanguageToggle
              currentLanguage={currentLanguage}
              onChange={handleLanguageChange}
              label={uiText(t("navbar.language"))}
            />
            <ThemeToggle theme={theme} onToggle={toggleTheme} labels={themeLabels} />
          </div>
          <div ref={mobileSearchContainerRef}>
            <Button variant="custom"
              type="button"
              className="mt-4 w-full border border-slate-700 text-slate-200 px-3 py-2 rounded-xl"
              onClick={() => setSearchOpen((prev) => !prev)}
            >
              {uiText(t("navbar.search.open"))}
            </Button>
            {searchOpen && (
              <form onSubmit={handleSearchSubmit} className="relative mt-3">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="h-5 w-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                >
                  <path
                    fill="currentColor"
                    d="M10.5 3a7.5 7.5 0 1 1-4.7 13.34l-2.57 2.57a1 1 0 1 1-1.42-1.42l2.57-2.57A7.5 7.5 0 0 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z"
                  />
                </svg>
                <Input
                  type="search"
                  placeholder={uiText(t("navbar.search.placeholder"))}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="w-full bg-slate-900/70 border border-slate-700 rounded-xl pl-11 pr-4 py-2 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
                />
                {query.trim() && (
                  <Panel as="div" layout="plain" className="mt-2  rounded-xl p-2">
                    {searchResults.length > 0 ? (
                      <div className="space-y-1">
                        {searchResults.map((item) => (
                          <Button variant="custom"
                            key={`mobile-${item.path}-${item.title}`}
                            type="button"
                            className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-800/70 transition"
                            onClick={() => handleNavigate(item.path)}
                          >
                            <p className="text-sm text-slate-100">{uiText(item.title)}</p>
                            <p className="text-xs text-slate-400">{uiText(item.subtitle)}</p>
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <p className="px-3 py-2 text-sm text-slate-400">{uiText(t("navbar.search.none"))}</p>
                    )}
                  </Panel>
                )}
              </form>
            )}
          </div>
        </Panel>
      )}
    </header>
  );
}
