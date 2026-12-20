import { describe, it, expect } from 'vitest';
import { codedError, loginErrorKey } from './login-error';

describe('loginErrorKey', () => {
	it('maps wrong credentials to the translated message key', () => {
		expect(loginErrorKey(codedError('Login failed', 'invalid_credentials'))).toBe('login.error.invalid');
	});
	it('maps an inactive account to the same key', () => {
		expect(loginErrorKey(codedError('Account is inactive', 'account_inactive'))).toBe('login.error.invalid');
	});
	it('leaves other errors alone (their own message is shown)', () => {
		expect(loginErrorKey(codedError('Network down'))).toBeNull();
		expect(loginErrorKey(codedError('Boom', 'something_else'))).toBeNull();
		expect(loginErrorKey(new Error('Plain'))).toBeNull();
		expect(loginErrorKey('not an error')).toBeNull();
	});
});

describe('codedError', () => {
	it('keeps the message and only sets a code when given', () => {
		const withCode = codedError('x', 'c');
		expect(withCode.message).toBe('x');
		expect(withCode.code).toBe('c');
		expect('code' in codedError('x')).toBe(false);
	});
});
