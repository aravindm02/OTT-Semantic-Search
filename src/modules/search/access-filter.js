/**
 * Access rules, applied on the KEYWORD index for every mode — semantic candidates included.
 * Simplified mirror of search-api searchES (maturity levels 0–5, geo_type 2/3, visibility,
 * sho_type). In production this module is replaced by the existing filter chain, untouched.
 */

export const ALLOWED_SHO_TYPES = [1, 2, 4, 6, 8];
export const SHO_TYPES_WITHOUT_AGE_FILTER = [4]; // Live
export const CONTENT_AGE_LIMITS = [0, 1, 2, 3, 4, 5];
export const DEFAULT_MATURITY = 5;
export const KIDS_MATURITY = 1;

export const normalizeMaturity = raw => {
	const n = Number(raw);
	return CONTENT_AGE_LIMITS.includes(n) ? n : DEFAULT_MATURITY;
};

export const allowedAgeLimits = maturity =>
	CONTENT_AGE_LIMITS.slice(0, CONTENT_AGE_LIMITS.indexOf(normalizeMaturity(maturity)) + 1);

/** Same semantics as search-api geoRestriction.util: 2 = allow-list, 3 = block-list, else worldwide. */
export const buildGeoFilter = country => {
	if (!country) return null;
	const inArea = { term: { 'geo_area.code': String(country).toUpperCase() } };
	return {
		bool: {
			should: [
				{ bool: { must_not: { terms: { geo_type: [2, 3] } } } },
				{ bool: { must: [{ term: { geo_type: 2 } }, inArea] } },
				{ bool: { must: [{ term: { geo_type: 3 } }], must_not: [inArea] } }
			],
			minimum_should_match: 1
		}
	};
};

/**
 * @param {{maturity?: number, country?: string, shoType?: number}} ctx
 * @returns {object[]} ES bool.filter clauses
 */
export const buildAccessFilter = ({ maturity, country, shoType } = {}) => {
	const shoTypes = shoType && ALLOWED_SHO_TYPES.includes(Number(shoType)) ? [Number(shoType)] : ALLOWED_SHO_TYPES;
	const filters = [
		{ term: { is_published: 1 } },
		{ term: { is_active: 1 } },
		{ bool: { must_not: { term: { is_archived: 1 } } } },
		{ terms: { sho_type: shoTypes } },
		{
			bool: {
				should: [
					{ terms: { age_limit: allowedAgeLimits(maturity) } },
					{ terms: { sho_type: SHO_TYPES_WITHOUT_AGE_FILTER } }
				],
				minimum_should_match: 1
			}
		}
	];
	const geo = buildGeoFilter(country);
	if (geo) filters.push(geo);
	return filters;
};

/** App-side re-check used by the leakage test — must agree with buildAccessFilter. */
export const isAllowed = (doc, { maturity, country } = {}) => {
	if (doc.is_published !== 1 || doc.is_active !== 1 || doc.is_archived === 1) return false;
	if (!SHO_TYPES_WITHOUT_AGE_FILTER.includes(doc.sho_type) && !allowedAgeLimits(maturity).includes(doc.age_limit)) {
		return false;
	}
	if (country) {
		const c = String(country).toUpperCase();
		const codes = (doc.geo_area || []).map(a => a.code);
		if (doc.geo_type === 2 && !codes.includes(c)) return false;
		if (doc.geo_type === 3 && codes.includes(c)) return false;
	}
	return true;
};
