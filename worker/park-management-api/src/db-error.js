// Turns a failed Supabase response into an Error with a safe, readable message
// and an HTTP status. The raw body stays in `error.raw` for the Worker log only,
// so users never see JSON like {"code":"PGRST204",...} on screen.

const OUT_OF_DATE = 'The database is out of date for this action. Please tell the administrator.';

const BY_CODE = {
  PGRST204: [500, OUT_OF_DATE], // column missing from the schema cache
  PGRST205: [500, OUT_OF_DATE], // table missing from the schema cache
  '23505': [409, 'This entry already exists.'],
  '23503': [400, 'A related record was not found.'],
  '23502': [400, 'A required field is missing.'],
  '22P02': [400, 'A value has the wrong format.'],
  '42501': [403, 'You are not allowed to do this.'],
};

export function describeDbError(rawText, httpStatus) {
  let body = null;
  try { body = JSON.parse(rawText); } catch { /* not JSON */ }

  const mapped = body && BY_CODE[body.code];
  if (mapped) return { status: mapped[0], message: mapped[1] };

  // Supabase Auth (GoTrue) messages are already written for people.
  if (body && !body.code && typeof body.msg === 'string') {
    return { status: httpStatus >= 400 && httpStatus < 500 ? 400 : 500, message: body.msg };
  }
  if (httpStatus >= 400 && httpStatus < 500) {
    return { status: 400, message: 'The request could not be completed.' };
  }
  return { status: 500, message: 'The server could not complete the request. Please try again.' };
}

export async function dbError(res) {
  const raw = await res.text();
  const { status, message } = describeDbError(raw, res.status);
  const error = new Error(message);
  error.status = status;
  error.raw = raw;
  return error;
}
