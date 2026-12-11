// Isolated PostgreSQL (WASM) + pgvector. Run after SpringWrittenPracticeTest.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(process.env.PGLITE_PACKAGE_JSON || import.meta.url);
const { PGlite } = require('@electric-sql/pglite');
const { vector } = require('@electric-sql/pglite/vector');
const records = JSON.parse(await readFile(new URL('../../backend/build/reports/spring-written/vectors.json', import.meta.url)));
const db = new PGlite({ extensions: { vector } });
try {
  await db.exec('CREATE EXTENSION vector; CREATE TABLE rubric (question text, item int, embedding vector(256), PRIMARY KEY(question, item))');
  for (const r of records) {
    await db.query('INSERT INTO rubric VALUES ($1,$2,$3::vector)', [r.question, r.item, JSON.stringify(r.vector)]);
  }
  for (const r of records) {
    const { rows } = await db.query('SELECT item, vector_dims(embedding) AS dims FROM rubric WHERE question=$1 ORDER BY embedding <=> $2::vector LIMIT 1', [r.question, JSON.stringify(r.vector)]);
    assert.equal(rows[0].item, r.item);
    assert.equal(rows[0].dims, 256);
  }
  console.log(records.length + ' reference vectors inserted and retrieved by cosine distance');
} finally { await db.close(); }
