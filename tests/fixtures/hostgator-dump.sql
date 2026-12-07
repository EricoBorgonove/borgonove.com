-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Tempo de geração: 07/12/2026 às 10:00
-- Versão do servidor: 10.6.20-MariaDB-cll-lve
-- Versão do PHP: 8.3.14
--
-- Sample export (Exportar > Personalizado > Dados) used by
-- tests/mariadb.test.mjs. The password hash is a test one, made with
-- php -r 'echo password_hash("senha-de-teste-do-php", PASSWORD_DEFAULT);'

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Banco de dados: `hgusr_blog`
--

--
-- Despejando dados para a tabela `admin_users`
--

INSERT INTO `admin_users` (`id`, `username`, `display_name`, `password_hash`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 'admin-hostgator', 'Admin HostGator', '$2y$10$VdHd2I/hVHCXrOHfVsuq1uRjPcvr.MU3KEalnPt31aLM8WvmsQ4iO', 1, '2026-03-10 13:00:00', '2026-03-10 13:00:00'),
(2, 'ex-colaborador', 'Ex Colaborador', '$2y$10$VdHd2I/hVHCXrOHfVsuq1uRjPcvr.MU3KEalnPt31aLM8WvmsQ4iO', 0, '2026-03-11 13:00:00', '2026-03-11 13:00:00');

-- --------------------------------------------------------

--
-- Despejando dados para a tabela `blog_posts`
--

INSERT INTO `blog_posts` (`id`, `slug`, `title_pt`, `title_en`, `excerpt_pt`, `excerpt_en`, `content_pt`, `content_en`, `cover_image_url`, `status`, `published_at`, `created_at`, `updated_at`) VALUES
(1, 'bem-vindo-ao-blog-tech', 'Bem-vindo ao blog da Borgonove.Tech', 'Welcome to the Borgonove.Tech blog', 'Este espaco vai concentrar artigos tecnicos, trilhas e atualizacoes das disciplinas.', 'This space will centralize technical articles, study tracks, and discipline updates.', 'Este e o primeiro post da estrutura nova do blog. A partir daqui, os artigos serao publicados pela area administrativa.', 'This is the first post of the new blog structure. From here, articles will be published from the administrative area.', NULL, 'published', '2026-03-10 10:00:00', '2026-03-10 13:00:00', '2026-03-12 21:15:00'),
(2, 'arquitetura-em-camadas', 'Arquitetura em camadas na prática', 'Layered architecture in practice', 'Como separar apresentação, domínio e dados.', 'How to split presentation, domain and data.', 'Primeiro parágrafo com acentuação: ação, coração, código.\n\nSegundo parágrafo com <b>tags</b> que devem aparecer como texto.', 'First paragraph.\n\nSecond paragraph.', 'https://images.example.com/capa-arquitetura.jpg', 'published', '2026-05-02 09:30:00', '2026-05-01 18:00:00', '2026-05-02 12:30:00'),
(3, 'rascunho-ideias', 'Ideias soltas', 'Loose ideas', '', '', 'Ainda não publicado.', 'Not published yet.', NULL, 'draft', NULL, '2026-06-01 15:00:00', '2026-06-01 15:00:00');
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
