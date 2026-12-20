import { describe, it, expect } from 'vitest';
import { describeDbError, dbError } from '../../worker/park-management-api/src/db-error.js';

const PGRST204 = '{"code":"PGRST204","details":null,"hint":null,"message":"Could not find the \'amount\' column of \'payments\' in the schema cache"}';

describe('describeDbError', () => {
  it('turns the PGRST204 schema-cache error into a readable 500', () => {
    const { status, message } = describeDbError(PGRST204, 400);
    expect(status).toBe(500);
    expect(message).toMatch(/out of date/i);
    expect(message).not.toMatch(/PGRST|amount|schema cache|\{/);
  });

  it.each([
    ['23505', 409, /already exists/i],
    ['23503', 400, /related record/i],
    ['23502', 400, /required field/i],
    ['22P02', 400, /wrong format/i],
    ['42501', 403, /not allowed/i],
  ])('maps Postgres code %s to %i', (code, status, message) => {
    const out = describeDbError(JSON.stringify({ code, message: 'technical details' }), 400);
    expect(out.status).toBe(status);
    expect(out.message).toMatch(message);
  });

  it('keeps already-readable Supabase Auth messages', () => {
    const out = describeDbError('{"msg":"A user with this email address has already been registered"}', 422);
    expect(out).toEqual({ status: 400, message: 'A user with this email address has already been registered' });
  });

  it('never leaks unknown or non-JSON bodies', () => {
    expect(describeDbError('boom <html>', 502)).toEqual({
      status: 500, message: 'The server could not complete the request. Please try again.' });
    expect(describeDbError('{"code":"XX999","message":"secret detail"}', 400)).toEqual({
      status: 400, message: 'The request could not be completed.' });
  });
});

describe('dbError', () => {
  it('builds an Error with a safe message, status and the raw body for logging', async () => {
    const error = await dbError(new Response(PGRST204, { status: 400 }));
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(500);
    expect(error.message).not.toContain('PGRST204');
    expect(error.raw).toBe(PGRST204);
  });
});
