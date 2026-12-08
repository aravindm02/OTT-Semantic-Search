/** Builds one master_detail-shaped sample title (defaults: worldwide, published, active). */
export const sampleTitle = (slug, title, sho_type, default_language, age_limit, release_year, genres, tags, cast, directors, description, extra = {}) => ({
	slug, title, sho_type, default_language, age_limit, release_year, genres, tags, cast, directors, description,
	geo_type: 1, geo_area: [], is_published: 1, is_active: 1, is_archived: 0, ...extra
});
