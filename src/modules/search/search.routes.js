import { Router } from 'express';
import { config } from '../../config.js';
import { KIDS_MATURITY, normalizeMaturity } from './access-filter.js';
import { SEARCH_MODES, search } from './search.service.js';
import { browse } from './browse.service.js';

const router = Router();

/**
 * Profile context arrives as headers, like the OTT apps send them:
 *   x-profile-maturity: 0..5  (or x-profile-type: kids)
 *   device_countrycode: ISO country
 */
const readContext = (req, input) => ({
	maturity:
		String(req.headers['x-profile-type'] || '').toLowerCase() === 'kids'
			? KIDS_MATURITY
			: normalizeMaturity(req.headers['x-profile-maturity']),
	country: req.headers.device_countrycode || req.headers['x-country'] || undefined,
	shoType: input.sho_type ? Number(input.sho_type) : undefined
});

const validate = input => {
	const q = String(input.q ?? input.query ?? '').trim();
	const mode = String(input.mode || 'hybrid').toLowerCase();
	const page = Math.max(parseInt(input.page, 10) || 1, 1);
	const limit = Math.min(Math.max(parseInt(input.limit, 10) || 10, 1), config.search.maxLimit);
	if (q.length < 2) return { error: 'q must be at least 2 characters' };
	if (q.length > 300) return { error: 'q must be at most 300 characters' };
	if (![...SEARCH_MODES, 'compare'].includes(mode)) {
		return { error: `mode must be one of ${[...SEARCH_MODES, 'compare'].join(', ')}` };
	}
	return { q, mode, page, limit };
};

const handler = async (req, res) => {
	const input = req.method === 'GET' ? req.query : req.body || {};
	const params = validate(input);
	if (params.error) return res.status(400).json({ status: 'error', message: params.error });
	const ctx = readContext(req, input);
	try {
		if (params.mode === 'compare') {
			const modes = await Promise.all(SEARCH_MODES.map(mode => search({ ...params, mode, ctx })));
			return res.json({ status: 'success', context: ctx, response: Object.fromEntries(SEARCH_MODES.map((m, i) => [m, modes[i]])) });
		}
		return res.json({ status: 'success', context: ctx, response: await search({ ...params, ctx }) });
	} catch (err) {
		console.error('[search] failed', err);
		return res.status(500).json({ status: 'error', message: 'search failed' });
	}
};

// Default listing before any query: every title this profile/country may see, newest first.
router.get('/browse', async (req, res) => {
	const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
	const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
	try {
		const ctx = readContext(req, req.query);
		return res.json({ status: 'success', context: ctx, response: await browse({ ctx, page, limit }) });
	} catch (err) {
		console.error('[browse] failed', err);
		return res.status(500).json({ status: 'error', message: 'browse failed' });
	}
});

// GET mirrors the existing /elastic/search; POST matches the POC brief.
router.get('/search', handler);
router.post('/search', handler);

export default router;
