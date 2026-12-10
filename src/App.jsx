import { BrowserRouter, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import RequireAdmin from "./components/RequireAdmin";
import ScrollToTop from "./components/ScrollToTop";
import MainLayout from "./layout/MainLayout";
import Home from "./pages/Home";

const LaboratorioUi = lazy(() => import("./pages/LaboratorioUi"));
const AdminArea = lazy(() => import("./pages/AdminArea"));
const AdminBlog = lazy(() => import("./pages/AdminBlog"));
const AdminBlogEditor = lazy(() => import("./pages/AdminBlogEditor"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const AdminTechPlayDisciplina = lazy(() => import("./pages/AdminTechPlayDisciplina"));
const AdminTechPlayDisciplinas = lazy(() => import("./pages/AdminTechPlayDisciplinas"));
const Afd = lazy(() => import("./pages/Afd"));
const Algoritmos = lazy(() => import("./pages/Algoritmos"));
const AlgoritmosLinguagemNatural = lazy(() => import("./pages/AlgoritmosLinguagemNatural"));
const AnaliseDados = lazy(() => import("./pages/AnaliseDados"));
const AnaliseDadosLista = lazy(() => import("./pages/AnaliseDadosLista"));
const ArquiteturaSoftware = lazy(() => import("./pages/ArquiteturaSoftware"));
const ArquiteturaSoftwareAulas = lazy(() => import("./pages/ArquiteturaSoftwareAulas"));
const AvisoPrivacidade = lazy(() => import("./pages/AvisoPrivacidade"));
const BuscaCep = lazy(() => import("./pages/BuscaCep"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const CalculadoraJuros = lazy(() => import("./pages/CalculadoraJuros"));
const ComparadorTextos = lazy(() => import("./pages/ComparadorTextos"));
const Contato = lazy(() => import("./pages/Contato"));
const ConversorDataHora = lazy(() => import("./pages/ConversorDataHora"));
const Disciplinas = lazy(() => import("./pages/Disciplinas"));
const Docker = lazy(() => import("./pages/Docker"));
const Esbmc = lazy(() => import("./pages/Esbmc"));
const EsbmcInstalacao = lazy(() => import("./pages/EsbmcInstalacao"));
const EsbmcTabelasComandos = lazy(() => import("./pages/EsbmcTabelasComandos"));
const GitGithub = lazy(() => import("./pages/GitGithub"));
const GeradorQrCode = lazy(() => import("./pages/GeradorQrCode"));
const GeradorSenhas = lazy(() => import("./pages/GeradorSenhas"));
const Imc = lazy(() => import("./pages/Imc"));
const MockSqlJson = lazy(() => import("./pages/MockSqlJson"));
const ModelagemDados = lazy(() => import("./pages/ModelagemDados"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Pomodoro = lazy(() => import("./pages/Pomodoro"));
const Postgresql = lazy(() => import("./pages/Postgresql"));
const PostgresqlBancosTemporais = lazy(() => import("./pages/PostgresqlBancosTemporais"));
const PostgresqlExercicioBlocos = lazy(() => import("./pages/PostgresqlExercicioBlocos"));
const PostgresqlExercicioLista = lazy(() => import("./pages/PostgresqlExercicioLista"));
const PostgresqlExercicios = lazy(() => import("./pages/PostgresqlExercicios"));
const PostgresqlTabelaDetalhe = lazy(() => import("./pages/PostgresqlTabelaDetalhe"));
const PostgresqlTabelas = lazy(() => import("./pages/PostgresqlTabelas"));
const PostgresqlTopico = lazy(() => import("./pages/PostgresqlTopico"));
const Python = lazy(() => import("./pages/Python"));
const PythonEstacionamento = lazy(() => import("./pages/PythonEstacionamento"));
const PythonMatplotlib = lazy(() => import("./pages/PythonMatplotlib"));
const PythonPandasCsvExcel = lazy(() => import("./pages/PythonPandasCsvExcel"));
const PythonPandasExercicioPratico = lazy(() => import("./pages/PythonPandasExercicioPratico"));
const PythonPandasExerciciosBase = lazy(() => import("./pages/PythonPandasExerciciosBase"));
const PythonPandasExercicios = lazy(() => import("./pages/PythonPandasExercicios"));
const PythonPandasExerciciosLinks = lazy(() => import("./pages/PythonPandasExerciciosLinks"));
const PythonPandasProva = lazy(() => import("./pages/PythonPandasProva"));
const PythonPandas = lazy(() => import("./pages/PythonPandas"));
const PythonPandasTabelas = lazy(() => import("./pages/PythonPandasTabelas"));
const PythonSeaborn = lazy(() => import("./pages/PythonSeaborn"));
const Roadmaps = lazy(() => import("./pages/Roadmaps"));
const RoadmapCiberseguranca = lazy(() => import("./pages/RoadmapCiberseguranca"));
const RoadmapGitGithub = lazy(() => import("./pages/RoadmapGitGithub"));
const RoadmapJavaScript = lazy(() => import("./pages/RoadmapJavaScript"));
const RoadmapLogicaProgramacao = lazy(() => import("./pages/RoadmapLogicaProgramacao"));
const RoadmapPhp = lazy(() => import("./pages/RoadmapPhp"));
const RoadmapPythonPandas = lazy(() => import("./pages/RoadmapPythonPandas"));
const ProtocoloHttp = lazy(() => import("./pages/ProtocoloHttp"));
const SorteioInstagram = lazy(() => import("./pages/SorteioInstagram"));
const SorteioNumeros = lazy(() => import("./pages/SorteioNumeros"));
const SorteioTimes = lazy(() => import("./pages/SorteioTimes"));
const TestadorRegex = lazy(() => import("./pages/TestadorRegex"));
const TailwindCss = lazy(() => import("./pages/TailwindCss"));
const TailwindCssTabelas = lazy(() => import("./pages/TailwindCssTabelas"));
const TimerProva = lazy(() => import("./pages/TimerProva"));
const Utilidades = lazy(() => import("./pages/Utilidades"));
const ValidadorCpfCnpj = lazy(() => import("./pages/ValidadorCpfCnpj"));
const ProgramacaoDiscursiva = lazy(() => import("./pages/ProgramacaoDiscursiva"));

function RouteFallback() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-24" role="status">
      <p className="text-slate-400">Carregando… / Loading…</p>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <MainLayout>
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/laboratorio-ui" element={<LaboratorioUi />} />
          <Route path="/laboratorio-ui/:example" element={<LaboratorioUi />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminArea />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/techplay/disciplinas"
            element={
              <RequireAdmin>
                <AdminTechPlayDisciplinas />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/techplay/disciplinas/:disciplinaSlug"
            element={
              <RequireAdmin>
                <AdminTechPlayDisciplina />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/blog"
            element={
              <RequireAdmin>
                <AdminBlog />
              </RequireAdmin>
            }
          />
          {/* Different keys: saving a new post moves to its edit URL with a fresh editor. */}
          <Route
            path="/admin/blog/novo"
            element={
              <RequireAdmin>
                <AdminBlogEditor key="new" />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/blog/:id/editar"
            element={
              <RequireAdmin>
                <AdminBlogEditor key="edit" />
              </RequireAdmin>
            }
          />
          <Route path="/aviso-de-privacidade" element={<AvisoPrivacidade />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
          <Route path="/roadmaps" element={<Roadmaps />} />
          <Route path="/roadmaps/ciberseguranca" element={<RoadmapCiberseguranca />} />
          <Route path="/roadmaps/git-github" element={<RoadmapGitGithub />} />
          <Route path="/roadmaps/javascript" element={<RoadmapJavaScript />} />
          <Route path="/roadmaps/logica-programacao" element={<RoadmapLogicaProgramacao />} />
          <Route path="/roadmaps/php" element={<RoadmapPhp />} />
          <Route path="/roadmaps/python-pandas" element={<RoadmapPythonPandas />} />
          <Route path="/utilidades" element={<Utilidades />} />
          <Route path="/utilidades/busca-cep" element={<BuscaCep />} />
          <Route path="/utilidades/calculadora-juros" element={<CalculadoraJuros />} />
          <Route path="/utilidades/comparador-textos" element={<ComparadorTextos />} />
          <Route path="/utilidades/conversor-data-hora" element={<ConversorDataHora />} />
          <Route path="/utilidades/gerador-qrcode" element={<GeradorQrCode />} />
          <Route path="/utilidades/gerador-senhas" element={<GeradorSenhas />} />
          <Route path="/utilidades/imc" element={<Imc />} />
          <Route path="/utilidades/mock-sql-json" element={<MockSqlJson />} />
          <Route path="/utilidades/pomodoro" element={<Pomodoro />} />
          <Route path="/utilidades/sorteio-times" element={<SorteioTimes />} />
          <Route path="/utilidades/sorteio-instagram" element={<SorteioInstagram />} />
          <Route path="/utilidades/sorteio-numeros" element={<SorteioNumeros />} />
          <Route path="/utilidades/testador-regex" element={<TestadorRegex />} />
          <Route path="/utilidades/timer-prova" element={<TimerProva />} />
          <Route path="/utilidades/validador-cpf-cnpj" element={<ValidadorCpfCnpj />} />
          <Route path="/disciplinas" element={<Disciplinas />} />
          <Route path="/disciplinas/afd" element={<Afd />} />
          <Route path="/disciplinas/algoritmos" element={<Algoritmos />} />
          <Route path="/disciplinas/algoritmos/linguagem-natural" element={<AlgoritmosLinguagemNatural />} />
          <Route path="/disciplinas/algoritmos/programacao-discursiva" element={<ProgramacaoDiscursiva />} />
          <Route path="/disciplinas/analise-dados" element={<AnaliseDados />} />
          <Route path="/disciplinas/analise-dados/:listaSlug" element={<AnaliseDadosLista />} />
          <Route path="/disciplinas/arquitetura-software" element={<ArquiteturaSoftwareAulas />} />
          <Route path="/disciplinas/arquitetura-software/:aulaSlug" element={<ArquiteturaSoftwareAulas />} />
          <Route path="/disciplinas/arquitetura-software-techplay" element={<ArquiteturaSoftware />} />
          <Route path="/disciplinas/arquitetura-software-techplay/:temaSlug" element={<ArquiteturaSoftware />} />
          <Route path="/disciplinas/docker" element={<Docker />} />
          <Route path="/disciplinas/esbmc" element={<Esbmc />} />
          <Route path="/disciplinas/esbmc/instalacao" element={<EsbmcInstalacao />} />
          <Route path="/disciplinas/esbmc/tabelas-comandos" element={<EsbmcTabelasComandos />} />
          <Route path="/disciplinas/git-github" element={<GitGithub />} />
          <Route path="/disciplinas/modelagem-dados" element={<ModelagemDados />} />
          <Route path="/disciplinas/postgresql" element={<Postgresql />} />
          <Route path="/disciplinas/postgresql/bancos-temporais" element={<PostgresqlBancosTemporais />} />
          <Route path="/disciplinas/postgresql/exercicios" element={<PostgresqlExercicios />} />
          <Route path="/disciplinas/postgresql/exercicios/:listSlug" element={<PostgresqlExercicioBlocos />} />
          <Route path="/disciplinas/postgresql/exercicios/:listSlug/:exerciseSlug" element={<PostgresqlExercicioLista />} />
          <Route path="/disciplinas/postgresql/material-apoio" element={<PostgresqlTabelas />} />
          <Route path="/disciplinas/postgresql/material-apoio/:tableSlug" element={<PostgresqlTabelaDetalhe />} />
          <Route path="/disciplinas/postgresql/tabelas" element={<PostgresqlTabelas />} />
          <Route path="/disciplinas/postgresql/tabelas/:tableSlug" element={<PostgresqlTabelaDetalhe />} />
          <Route path="/disciplinas/postgresql/:topicSlug" element={<PostgresqlTopico />} />
          <Route path="/disciplinas/protocolo-http" element={<ProtocoloHttp />} />
          <Route path="/disciplinas/python" element={<Python />} />
          <Route path="/disciplinas/python/estacionamento" element={<PythonEstacionamento />} />
          <Route path="/disciplinas/python-pandas/listas-exercicios" element={<PythonPandasExerciciosLinks />} />
          <Route path="/disciplinas/python-pandas/listas-exercicios/:exerciseSlug" element={<PythonPandasExercicioPratico />} />
          <Route path="/disciplinas/python-pandas/prova" element={<PythonPandasProva />} />
          <Route path="/disciplinas/python-pandas/exercicios-base" element={<PythonPandasExerciciosBase />} />
          <Route path="/disciplinas/python-pandas/exercicios" element={<PythonPandasExercicios />} />
          <Route path="/disciplinas/python-pandas/matplotlib" element={<PythonMatplotlib />} />
          <Route path="/disciplinas/python-pandas/seaborn" element={<PythonSeaborn />} />
          <Route path="/disciplinas/python-pandas" element={<PythonPandas />} />
          <Route path="/disciplinas/python-pandas/csv-excel" element={<PythonPandasCsvExcel />} />
          <Route path="/disciplinas/python-pandas/tabelas" element={<PythonPandasTabelas />} />
          <Route path="/disciplinas/tailwind-css" element={<TailwindCss />} />
          <Route path="/disciplinas/tailwind-css/tabelas" element={<TailwindCssTabelas />} />
          <Route path="/contato/*" element={<Contato />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </MainLayout>
    </BrowserRouter>
  );
}
