// db/schema.sql is applied to existing databases, where CREATE TABLE IF NOT EXISTS
// does nothing. A column only reaches them through ADD COLUMN IF NOT EXISTS.
// This test fails if a column is added to a table definition without one.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sql = readFileSync(resolve(__dirname, '../../db/schema.sql'), 'utf8');
const unquote = (s) => s.replace(/"/g, '');

function tableColumns() {
  const tables = {};
  for (const m of sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\);/g)) {
    tables[m[1]] = [...m[2].split('\n')
      .map((l) => l.trim().replace(/,$/, ''))
      .filter((l) => l && !l.startsWith('--'))
      .map((l) => l.match(/^("?\w+"?)\s+(\w+(?:\([\d, ]+\))?)/))
      .filter(Boolean)
      .map((mm) => ({ name: unquote(mm[1]), type: mm[2] }))];
  }
  return tables;
}

function addedColumns() {
  const added = {};
  for (const m of sql.matchAll(/ALTER TABLE (\w+) ADD COLUMN IF NOT EXISTS ("?\w+"?) (\w+(?:\([\d, ]+\))?)/g)) {
    (added[m[1]] ??= {})[unquote(m[2])] = m[3];
  }
  return added;
}

describe('db/schema.sql column sync', () => {
  const tables = tableColumns();
  const added = addedColumns();

  it('finds the tables it is meant to check', () => {
    expect(Object.keys(tables)).toEqual(
      expect.arrayContaining(['spots', 'users', 'payments', 'invites', 'pending_registrations', 'incidents', 'sessions']));
  });

  for (const [table, columns] of Object.entries(tables)) {
    for (const { name, type } of columns.filter((c) => c.name !== 'id')) {
      it(`${table}.${name} has an ADD COLUMN IF NOT EXISTS with the same type`, () => {
        expect(added[table]?.[name], `missing: ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS "${name}" ${type};`).toBe(type);
      });
    }
  }

  it('payments.amount, the column that was missing in production, is covered', () => {
    expect(added.payments.amount).toBe('NUMERIC(10,2)');
  });
});
