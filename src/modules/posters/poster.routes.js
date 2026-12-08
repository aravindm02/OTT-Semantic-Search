import { Router } from 'express';
import { contentCollection } from '../../clients/mongo.js';
import { buildPosterSvg } from './poster.svg.js';

const router = Router();
const cache = new Map();

router.get('/:slug.svg', async (req, res) => {
	try {
		const { slug } = req.params;
		if (!cache.has(slug)) {
			const doc = await (await contentCollection()).findOne({ slug });
			if (!doc) return res.status(404).end();
			cache.set(slug, buildPosterSvg(doc));
		}
		res.set('Content-Type', 'image/svg+xml').set('Cache-Control', 'public, max-age=300').send(cache.get(slug));
	} catch (err) {
		res.status(500).end();
	}
});

/** Card image: a real poster when the content has one (production), otherwise the generated SVG. */
export const posterFor = source => source?.poster_url || (source?.slug ? `/api/v1/posters/${encodeURIComponent(source.slug)}.svg` : null);

export default router;
