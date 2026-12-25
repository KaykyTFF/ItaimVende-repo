import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../src/config/prisma.js';
import { ENV } from '../src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const BACKEND_DIR = path.resolve(__dirname, '..');

function runGit(cmd) {
  try {
    return execSync(cmd, { cwd: ROOT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function getSafeDbHost(urlStr) {
  if (!urlStr) return 'NAO DEFINIDA';
  try {
    const parsed = new URL(urlStr);
    return `${parsed.hostname}:${parsed.port || '5432'}${parsed.pathname}`;
  } catch {
    return 'FORMATO INVALIDO';
  }
}

async function checkEnv() {
  console.log('\n============================================================');
  console.log(' ITAIM VENDE - DIAGNOSTICO DE AMBIENTE PARA TESTES');
  console.log('============================================================\n');

  // 1. Git / Branches
  const currentBranch = runGit('git branch --show-current') || 'desconhecida';
  const hasAntes = Boolean(runGit('git rev-parse --verify antes'));
  console.log(`[Git] Branch atual: ${currentBranch}`);
  console.log(`[Git] Branch "antes" presente: ${hasAntes ? 'SIM (OK)' : 'NAO (pendente)'}`);

  // 2. Arquivos de configuracao (sem expor valores sensiveis)
  const hasEnv = fs.existsSync(path.join(BACKEND_DIR, '.env'));
  const hasEnvExample = fs.existsSync(path.join(BACKEND_DIR, '.env.example'));
  const hasEnvTestExample = fs.existsSync(path.join(BACKEND_DIR, '.env.test.example'));
  const secretLen = process.env.JWT_SECRET ? process.env.JWT_SECRET.length : 0;

  console.log(`[Env] backend/.env presente: ${hasEnv ? 'SIM' : 'NAO'}`);
  console.log(`[Env] backend/.env.example: ${hasEnvExample ? 'SIM' : 'NAO'} | .env.test.example: ${hasEnvTestExample ? 'SIM' : 'NAO'}`);
  console.log(`[Env] NODE_ENV=${ENV.NODE_ENV} | JWT_EXPIRES_IN=${ENV.JWT_EXPIRES_IN} | JWT_SECRET_LEN=${secretLen}`);
  console.log(`[Env] Destino BD (sem credenciais): ${getSafeDbHost(ENV.DATABASE_URL)}`);

  // 3. Banco PostgreSQL + extensao unaccent
  let dbOk = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    const users = await prisma.user.count();
    const products = await prisma.product.count();
    const unaccentExt = await prisma.$queryRaw`SELECT extname FROM pg_extension WHERE extname = 'unaccent'`;
    dbOk = true;
    console.log(`[DB]  PostgreSQL conectado (OK) | users=${users} | products=${products} | unaccent=${unaccentExt.length > 0 ? 'ATIVA' : 'INATIVA'}`);
  } catch (err) {
    const firstLine = (err.message || '').split(/\r?\n/).map((l) => l.trim()).find(Boolean) || err.name;
    console.log(`[DB]  FALHA ao conectar no PostgreSQL: ${firstLine}`);
    console.log('      Dica: para ambiente local isolado com dados ficticios, inicie o Docker Desktop e rode:');
    console.log('      docker compose -f docker-compose.test.yml up -d');
  } finally {
    await prisma.$disconnect().catch(() => {});
  }

  // 4. Servidor HTTP local
  const apiUrl = (process.env.TEST_API_URL || `http://localhost:${ENV.PORT}/api/v1`).replace(/\/+$/, '');
  let apiOk = false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${apiUrl}/health`, { signal: controller.signal });
    clearTimeout(timer);
    apiOk = res.ok;
    console.log(`[API] ${apiUrl}/health -> HTTP ${res.status} (${apiOk ? 'ONLINE' : 'RESPOSTA INESPERADA'})`);
  } catch (err) {
    console.log(`[API] ${apiUrl}/health -> OFFLINE (${err.name === 'AbortError' ? 'timeout' : err.code || err.message})`);
    console.log('      Dica: para testes de integracao/ataques HTTP, inicie o backend com: npm run dev');
  }

  console.log('\n------------------------------------------------------------');
  console.log(`Resumo: Git=${hasAntes ? 'OK' : 'PENDENTE'} | DB=${dbOk ? 'OK' : 'INDISPONIVEL'} | API=${apiOk ? 'ONLINE' : 'OFFLINE'}`);
  console.log('------------------------------------------------------------\n');
}

checkEnv();
