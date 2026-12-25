import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');
const BACKEND_DIR = path.resolve(__dirname, '../..');

describe('Suite de Seguranca - Pre-requisitos do Ambiente de Testes', () => {
  it('1. Branch "antes" deve existir para comparacao antes/depois', () => {
    const out = execSync('git rev-parse --verify antes', {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    }).trim();
    assert.ok(out.length >= 7, 'Commit da branch antes deve existir');
  });

  it('2. Arquivos .env sensiveis nao devem estar rastreados no Git', () => {
    const tracked = execSync('git ls-files', {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .filter(Boolean);

    const envTracked = tracked.filter((f) => {
      const base = path.basename(f);
      return (
        base === '.env' ||
        (base.startsWith('.env.') && !base.endsWith('.example'))
      );
    });

    assert.deepEqual(envTracked, [], `Arquivos sensiveis rastreados no Git: ${envTracked.join(', ')}`);
  });

  it('3. Templates .env.example, .env.test.example e pasta ataques/ devem existir', () => {
    assert.equal(fs.existsSync(path.join(BACKEND_DIR, '.env.example')), true);
    assert.equal(fs.existsSync(path.join(BACKEND_DIR, '.env.test.example')), true);
    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'docker-compose.test.yml')), true);
    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'ataques', 'README.md')), true);
  });
});
