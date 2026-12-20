// The Worker answers a failed login with a stable `code` next to its English text.
// Showing a translated message by code is more reliable than matching the text.
export type CodedError = Error & { code?: string };

const BAD_LOGIN_CODES = new Set(['invalid_credentials', 'account_inactive']);

export function codedError(message: string, code?: string): CodedError {
	const error: CodedError = new Error(message);
	if (code) error.code = code;
	return error;
}

/** Translation key for a failed login, or null when the message should be shown as is. */
export function loginErrorKey(err: unknown): 'login.error.invalid' | null {
	if (!(err instanceof Error)) return null;
	const code = (err as CodedError).code;
	return code && BAD_LOGIN_CODES.has(code) ? 'login.error.invalid' : null;
}
